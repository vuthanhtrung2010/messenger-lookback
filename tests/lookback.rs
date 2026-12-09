use laravel::testing::prelude::*;

#[laravel::test]
async fn the_dashboard_renders_when_the_archive_is_unavailable(app: Application) {
    app.get("/")
        .await
        .assert_ok()
        .assert_header("cache-control", "private, no-store")
        .assert_inertia()
        .component("Lookback")
        .has("error");
}
