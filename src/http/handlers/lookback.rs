use laravel::inertia::{self, Page, props};
use laravel::prelude::*;

use crate::archive::ArchiveState;

pub async fn index(state: Inject<ArchiveState>) -> Page {
    inertia::render(
        "Lookback",
        props! {
            archive => state.0.as_ref().ok(),
            error => state.0.as_ref().err(),
        },
    )
    .encrypt_history(true)
    .with_headers([
        ("cache-control", "private, no-store"),
        ("referrer-policy", "no-referrer"),
        ("x-robots-tag", "noindex"),
    ])
}
