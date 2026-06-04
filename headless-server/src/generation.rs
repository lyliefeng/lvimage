use chrono::Utc;
use serde::{Deserialize, Serialize};
use serde_json::json;
use uuid::Uuid;

use crate::error::AppError;

use super::{GenerationAsset, GenerationInput, GenerationTask};

const IMAGE_REQUEST_TIMEOUT_SECS: u64 = 300;

pub async fn create_generation(
    input: GenerationInput,
    model: Option<super::ModelProfile>,
) -> Result<GenerationTask, AppError> {
    if input.prompt.trim().is_empty() {
        return Err(AppError::Validation("Please enter a positive prompt".to_string()));
    }
    if input.model_id.trim().is_empty() {
        return Err(AppError::Validation("Please select an image model".to_string()));
    }
    if !(128..=4096).contains(&input.width) {
        return Err(AppError::Validation("Width must be between 128 and 4096".to_string()));
    }
    if !(128..=4096).contains(&input.height) {
        return Err(AppError::Validation("Height must be between 128 and 4096".to_string()));
    }
    if !(1..=4).contains(&input.batch_size) {
        return Err(AppError::Validation("Batch size must be between 1 and 4".to_string()));
    }

    let task_id = format!("task-{}", Uuid::new_v4());
    let created_at = Utc::now().to_rfc3339();

    if let Some(model) = model {
        if model.provider != "local-preview" {
            return create_remote_generation(input, model, task_id, created_at).await;
        }
    }

    create_local_generation(input, task_id, created_at)
}

fn create_local_generation(
    input: GenerationInput,
    task_id: String,
    created_at: String,
) -> Result<GenerationTask, AppError> {
    let mode_labels: std::collections::HashMap<&str, &str> = [
        ("txt2img", "T2I"),
        ("img2img", "I2I"),
        ("cover", "COVER"),
        ("icon", "ICON"),
        ("3d", "3D"),
        ("gif", "GIF"),
    ].into_iter().collect();

    let mode_colors: std::collections::HashMap<&str, (&str, &str)> = [
        ("txt2img", ("#1f6bff", "#7c3aed")),
        ("img2img", ("#10b981", "#38bdf8")),
        ("cover", ("#ff4d8d", "#ffb86b")),
        ("icon", ("#111827", "#60a5fa")),
        ("3d", ("#6366f1", "#f97316")),
        ("gif", ("#14b8a6", "#a3e635")),
    ].into_iter().collect();

    let (start_color, end_color) = mode_colors
        .get(input.mode.as_str())
        .copied()
        .unwrap_or(("#6366f1", "#f97316"));

    let mode_label = mode_labels.get(input.mode.as_str()).copied().unwrap_or("IMG");
    let format = if input.mode == "gif" { "gif" } else { "svg" };

    let assets: Vec<GenerationAsset> = (0..input.batch_size)
        .map(|index| {
            let seed = format!("{:016x}", Uuid::new_v4().as_u128() % u128::MAX);
            
            let svg = format!(
                r##"<svg xmlns="http://www.w3.org/2000/svg" width="{}" height="{}" viewBox="0 0 {} {}">
                <defs>
                    <linearGradient id="g" x1="0" x2="1" y1="0" y2="1">
                        <stop stop-color="{}"/><stop offset="1" stop-color="{}"/>
                    </linearGradient>
                    <filter id="shadow" x="-20%" y="-20%" width="140%" height="140%">
                        <feDropShadow dx="0" dy="18" stdDeviation="18" flood-color="#000" flood-opacity=".28"/>
                    </filter>
                </defs>
                <rect width="100%" height="100%" fill="url(#g)"/>
                <circle cx="24%" cy="20%" r="18%" fill="rgba(255,255,255,.22)"/>
                <circle cx="78%" cy="72%" r="22%" fill="rgba(255,255,255,.12)"/>
                <rect x="12%" y="14%" width="76%" height="72%" rx="4%" fill="rgba(6,17,31,.42)" stroke="rgba(255,255,255,.32)" filter="url(#shadow)"/>
                <text x="50%" y="45%" text-anchor="middle" fill="rgba(237,243,255,.94)" font-family="Arial" font-size="{}" font-weight="800">{}</text>
                <text x="50%" y="55%" text-anchor="middle" fill="rgba(237,243,255,.74)" font-family="monospace" font-size="{}">LVIMAGE PREVIEW · {}</text>
                <text x="50%" y="64%" text-anchor="middle" fill="rgba(237,243,255,.82)" font-family="Arial" font-size="{}">{}</text>
                </svg>"##,
                input.width,
                input.height,
                input.width,
                input.height,
                start_color,
                end_color,
                std::cmp::max(28, std::cmp::min(input.width, input.height) * 8 / 100),
                mode_label,
                std::cmp::max(14, std::cmp::min(input.width, input.height) * 26 / 1000),
                seed.to_uppercase(),
                std::cmp::max(16, std::cmp::min(input.width, input.height) * 3 / 100),
                input.prompt.chars().take(36).collect::<String>()
            );

            GenerationAsset {
                id: format!("asset-{}", Uuid::new_v4()),
                task_id: task_id.clone(),
                title: format!("{} {}", mode_label, index + 1),
                width: input.width,
                height: input.height,
                format: format.to_string(),
                data_url: if format == "gif" {
                    "data:image/gif;base64,R0lGODlhAQABAIAAAAAAAP///yH/C05FVFNDQVBFMi4wAwEAAAAh+QQAFAAAACwAAAAAAQABAAACAkQBACH5BAAUAAAALAAAAAABAAEAAAICTAEAOw==".to_string()
                } else {
                    format!("data:image/svg+xml;charset=utf-8,{}", urlencoding::encode(&svg))
                },
                local_path: None,
                created_at: created_at.clone(),
            }
        })
        .collect();

    Ok(GenerationTask {
        id: task_id,
        mode: input.mode,
        prompt: input.prompt,
        negative_prompt: input.negative_prompt,
        model_id: input.model_id,
        width: input.width,
        height: input.height,
        batch_size: input.batch_size,
        steps: input.steps,
        seed: input.seed,
        style: input.style,
        mode_options: json!({}),
        status: "completed".to_string(),
        error: None,
        assets,
        created_at,
    })
}

async fn create_remote_generation(
    input: GenerationInput,
    model: super::ModelProfile,
    task_id: String,
    created_at: String,
) -> Result<GenerationTask, AppError> {
    let format = if input.mode == "gif" { "gif" } else { "png" };

    let client = reqwest::Client::builder()
        .timeout(std::time::Duration::from_secs(IMAGE_REQUEST_TIMEOUT_SECS))
        .build()
        .map_err(|e| AppError::Internal(e.to_string()))?;

    let api_path = match model.api_protocol.as_deref() {
        Some("dashscope-wanxiang") => "api/v1/services/aigc/multimodal-generation/generation",
        Some("mgtv-storyboard") => "openapi/v1/storyboard/generateByPromptV2",
        _ => "v1/images/generations",
    };

    let endpoint = super::api_endpoint::join_api_endpoint(
        &model.endpoint,
        model.api_path.as_deref().or(Some(api_path)),
        "v1/images/generations",
    ).map_err(|e| AppError::Validation(e.to_string()))?;

    let request_body = if model.api_protocol.as_deref() == Some("dashscope-wanxiang") {
        json!({
            "model": model.model,
            "input": {
                "messages": [{ "role": "user", "content": [{ "text": input.prompt.trim() }] }]
            },
            "parameters": {
                "n": input.batch_size,
                "size": format!("{}*{}", input.width, input.height),
                "negative_prompt": input.negative_prompt.trim()
            }
        })
    } else {
        json!({
            "model": model.model,
            "prompt": input.prompt.trim(),
            "n": input.batch_size,
            "size": format!("{}x{}", input.width, input.height)
        })
    };

    let response = client
        .post(&endpoint)
        .bearer_auth(model.api_key.trim())
        .json(&request_body)
        .send()
        .await
        .map_err(|e| AppError::Internal(format!("Request failed: {}", e)))?;

    if !response.status().is_success() {
        let status = response.status().as_u16();
        let text = response.text().await.unwrap_or_default();
        return Err(AppError::Internal(format!("API returned HTTP {}: {}", status, text)));
    }

    let payload: serde_json::Value = response
        .json()
        .await
        .map_err(|e| AppError::Internal(format!("Parse response failed: {}", e)))?;

    let images = extract_images_from_response(&payload);
    if images.is_empty() {
        return Err(AppError::Internal("No images returned from API".to_string()));
    }

    let assets: Vec<GenerationAsset> = images
        .iter()
        .take(input.batch_size as usize)
        .enumerate()
        .map(|(index, url)| GenerationAsset {
            id: format!("asset-{}", Uuid::new_v4()),
            task_id: task_id.clone(),
            title: format!("Image {}", index + 1),
            width: input.width,
            height: input.height,
            format: format.to_string(),
            data_url: url.clone(),
            local_path: None,
            created_at: created_at.clone(),
        })
        .collect();

    Ok(GenerationTask {
        id: task_id,
        mode: input.mode,
        prompt: input.prompt,
        negative_prompt: input.negative_prompt,
        model_id: input.model_id,
        width: input.width,
        height: input.height,
        batch_size: input.batch_size,
        steps: input.steps,
        seed: input.seed,
        style: input.style,
        mode_options: json!({}),
        status: "completed".to_string(),
        error: None,
        assets,
        created_at,
    })
}

fn extract_images_from_response(value: &serde_json::Value) -> Vec<String> {
    let mut images = Vec::new();
    extract_images_recursive(value, &mut images);
    images
}

fn extract_images_recursive(value: &serde_json::Value, output: &mut Vec<String>) {
    match value {
        serde_json::Value::Object(map) => {
            for (key, val) in map {
                let key_lower = key.to_lowercase();
                if key_lower == "url" || key_lower == "b64_json" || key_lower == "image" || key_lower == "image_url" {
                    if let serde_json::Value::String(s) = val {
                        if !s.trim().is_empty() && (s.starts_with("data:image/") || s.starts_with("http")) {
                            output.push(s.clone());
                        }
                    }
                }
                if let serde_json::Value::String(s) = val {
                    if (key_lower.contains("url") || key_lower.contains("image")) 
                       && (s.starts_with("http") || s.starts_with("data:")) {
                        output.push(s.clone());
                    }
                }
                extract_images_recursive(val, output);
            }
        }
        serde_json::Value::Array(arr) => {
            for item in arr {
                extract_images_recursive(item, output);
            }
        }
        _ => {}
    }
}
