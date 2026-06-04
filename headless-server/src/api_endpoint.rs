use std::path::Path;

use serde::{Deserialize, Serialize};

#[derive(Debug, thiserror::Error)]
pub enum ApiEndpointError {
    #[error("Invalid API endpoint: {0}")]
    InvalidUrl(String),
}

pub fn join_api_endpoint(
    base_url: &str,
    api_path: Option<&str>,
    default_path: &str,
) -> Result<String, ApiEndpointError> {
    let mut base = base_url.trim().trim_end_matches('/').to_string();
    
    let api_path = api_path.unwrap_or(default_path).trim().trim_matches('/');
    if api_path.is_empty() {
        return Ok(base);
    }

    // Check if base_url already has the path and truncate
    let base_lower = base.to_lowercase();
    let api_lower = api_path.to_lowercase();
    
    // If base already ends with api path, don't duplicate
    if base_lower.ends_with(&api_lower) {
        return Ok(base);
    }
    
    // Otherwise, append
    if !base.ends_with('/') {
        base.push('/');
    }
    base.push_str(api_path);
    
    Ok(base)
}