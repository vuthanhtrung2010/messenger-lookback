use laravel::config::Section;

#[derive(Clone, Section)]
pub struct LookbackConfig {
    #[env("MESSENGER_ARCHIVE", default = "storage/app/messages.zip")]
    pub path: String,

    #[env("MESSENGER_OWNER")]
    pub owner: Option<String>,
}
