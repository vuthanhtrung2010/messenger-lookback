use std::fs::File;

use laravel::foundation::ApplicationBuilder;
use laravel::{Application, inertia};

use crate::archive::{Archive, ArchiveState};
use crate::config::LookbackConfig;
use crate::http::middleware::HandleInertiaRequests;
use crate::routes;

pub fn configure() -> ApplicationBuilder {
    Application::configure()
        .with_services(|app| {
            app.singleton(async |app| {
                let config = app.config().section::<LookbackConfig>().clone();
                let loaded = tokio::task::spawn_blocking(move || {
                    Archive::read(File::open(config.path)?, config.owner.as_deref())
                })
                .await;

                Ok(ArchiveState(match loaded {
                    Ok(result) => result.map_err(|error| error.to_string()),
                    Err(_) => Err("The archive import could not finish.".to_owned()),
                }))
            });
        })
        .with_routing(|routing, _| {
            routing.web(routes::web::routes).health("/up");
        })
        .with_middleware(|middleware, _| {
            middleware.web(|web| {
                web.append(inertia::middleware(HandleInertiaRequests));
            });
        })
}

pub fn create() -> Application {
    configure().create()
}
