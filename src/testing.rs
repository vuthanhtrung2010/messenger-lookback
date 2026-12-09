use laravel::foundation::ApplicationBuilder;

pub fn create() -> laravel::Application {
    configure().create()
}

pub fn configure() -> ApplicationBuilder {
    crate::configure().for_testing(env!("CARGO_MANIFEST_DIR")).with_envs([
        ("CACHE_STORE", "memory"),
        ("SESSION_DRIVER", "memory"),
        ("INERTIA_SSR", "false"),
        ("MESSENGER_ARCHIVE", "storage/app/missing-test-archive.zip"),
    ])
}
