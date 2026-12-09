use laravel::config::Section;
use laravel::prelude::*;

use crate::archive::ArchiveState;
use crate::config::LookbackConfig;

pub async fn show(
    Params((conversation, image)): Params<(usize, usize)>,
    state: Inject<ArchiveState>,
    config: Section<LookbackConfig>,
) -> Response {
    let attachment = state
        .0
        .as_ref()
        .ok()
        .and_then(|archive| archive.conversations.iter().find(|thread| thread.id == conversation))
        .and_then(|thread| thread.images.get(image))
        .cloned();
    let Some(attachment) = attachment else {
        return StatusCode::NOT_FOUND.into_response();
    };
    let content_type = attachment.content_type;
    let bytes = tokio::task::spawn_blocking(move || attachment.read(&config.path)).await;
    match bytes {
        Ok(Ok(bytes)) => bytes.with_headers([
            ("content-type", content_type),
            ("cache-control", "private, no-store"),
            ("x-content-type-options", "nosniff"),
        ]),
        _ => StatusCode::NOT_FOUND.into_response(),
    }
}
