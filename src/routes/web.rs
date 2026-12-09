use laravel::prelude::*;

use crate::http::handlers::{first_message_images, lookback};

pub fn routes(route: &mut Router) {
    route.get("/", lookback::index);
    route.get(
        "/conversations/{conversation}/first-message/images/{image}",
        first_message_images::show,
    );
    route.fallback(async || laravel::abort(404));
}
