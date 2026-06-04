use serde::{Deserialize, Serialize};

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct ModelProfile {
    pub id: String,
    pub name: String,
    pub provider: String,
    pub endpoint: String,
    #[serde(default)]
    pub api_path: Option<String>,
    #[serde(default)]
    pub api_protocol: Option<String>,
    pub api_key: String,
    #[serde(default)]
    pub api_secret: Option<String>,
    pub model: String,
    pub kind: String,
    pub is_primary: bool,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct ModelTestResult {
    pub ok: bool,
    pub message: String,
}

pub async fn test_model(profile: ModelProfile) -> Result<ModelTestResult, crate::error::AppError> {
    if profile.endpoint.trim().is_empty() {
        return Ok(ModelTestResult {
            ok: false,
            message: "Please fill in the API endpoint".to_string(),
        });
    }
    if profile.api_key.trim().is_empty() {
        return Ok(ModelTestResult {
            ok: false,
            message: "Please fill in the API Key".to_string(),
        });
    }
    if profile.kind == "text" && profile.model.trim().is_empty() {
        return Ok(ModelTestResult {
            ok: false,
            message: "Please fill in the text model ID".to_string(),
        });
    }
    if profile.kind == "image" && profile.model.trim().is_empty() {
        return Ok(ModelTestResult {
            ok: false,
            message: "Please fill in the image model ID".to_string(),
        });
    }

    Ok(ModelTestResult {
        ok: true,
        message: "Model validated".to_string(),
    })
}