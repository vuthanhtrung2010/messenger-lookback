use std::cmp::Reverse;
use std::collections::{BTreeMap, HashMap, HashSet};
use std::fs::File;
use std::io::{Read, Seek};

use serde::{Deserialize, Serialize};
use time::{OffsetDateTime, UtcOffset};
use zip::ZipArchive;

const MAX_IMAGE_BYTES: u64 = 16 * 1024 * 1024;
const MAX_THREAD_BYTES: u64 = 64 * 1024 * 1024;
const BANGKOK: UtcOffset = match UtcOffset::from_hms(7, 0, 0) {
    Ok(offset) => offset,
    Err(_) => panic!("Invalid Bangkok offset"),
};

pub struct ArchiveState(pub Result<Archive, String>);

#[derive(Debug, thiserror::Error)]
pub enum ImportError {
    #[error("The ZIP file could not be opened or read.")]
    File(#[from] std::io::Error),
    #[error("The file could not be read as a supported ZIP archive.")]
    Zip(#[from] zip::result::ZipError),
    #[error("A conversation file does not match the Messenger export format.")]
    Json(#[from] serde_json::Error),
    #[error("No conversation JSON files were found at the root of the ZIP.")]
    Empty,
    #[error("A conversation JSON file exceeds 64 MiB.")]
    ThreadTooLarge,
    #[error("An image exceeds 16 MiB.")]
    ImageTooLarge,
    #[error("A message has an invalid timestamp.")]
    Timestamp,
    #[error("MESSENGER_OWNER does not match an export participant or sender.")]
    Owner,
}

#[derive(Default, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct Archive {
    pub owner: Option<String>,
    pub conversations: Vec<Conversation>,
    pub totals: Counts,
    pub activity: Activity,
    pub first: Option<i64>,
    pub last: Option<i64>,
    pub active_days: usize,
}

#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
pub struct Conversation {
    pub id: usize,
    pub name: String,
    pub participants: Vec<String>,
    pub counts: Counts,
    pub activity: Activity,
    pub first: Option<Message>,
    pub last: Option<i64>,
    pub active_days: usize,
    #[serde(skip)]
    pub(crate) images: Vec<ArchiveImage>,
}

#[derive(Default, Serialize)]
pub struct Counts {
    pub sent: usize,
    pub received: usize,
    pub other: usize,
}

type Activity = BTreeMap<String, Counts>;

#[derive(Deserialize)]
#[serde(rename_all = "camelCase")]
struct ExportThread {
    participants: Vec<String>,
    thread_name: String,
    messages: Vec<ExportMessage>,
}

#[derive(Deserialize)]
#[serde(rename_all = "camelCase")]
struct ExportMessage {
    #[serde(default)]
    sender_name: String,
    timestamp: i64,
    text: Option<String>,
    #[serde(rename = "type", default)]
    kind: String,
    #[serde(default)]
    is_unsent: bool,
    #[serde(default)]
    media: Vec<ExportMedia>,
}

#[derive(Deserialize)]
struct ExportMedia {
    uri: String,
}

#[derive(Clone)]
pub(crate) struct ArchiveImage {
    path: String,
    pub(crate) content_type: &'static str,
}

#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
pub struct Message {
    pub sender: String,
    pub timestamp: i64,
    pub text: Option<String>,
    pub kind: String,
    pub is_unsent: bool,
    pub images: usize,
    #[serde(skip)]
    media_paths: Vec<String>,
}

impl Archive {
    pub fn read(data: impl Read + Seek, owner: Option<&str>) -> Result<Self, ImportError> {
        let mut zip = ZipArchive::new(data)?;
        let mut images_by_path = HashMap::new();
        let mut images_by_name = HashMap::new();
        for name in zip.file_names() {
            let Some(content_type) = image_type(name) else { continue };
            images_by_path.insert(name.to_owned(), content_type);
            let basename = name.rsplit('/').next().unwrap_or(name);
            images_by_name
                .entry(basename.to_owned())
                .and_modify(|image| *image = None)
                .or_insert(Some(ArchiveImage {
                    path: name.to_owned(),
                    content_type,
                }));
        }

        let mut threads = Vec::<ExportThread>::new();
        let mut bytes = Vec::new();

        let mut thread_names: Vec<_> = zip
            .file_names()
            .filter(|name| !name.contains('/') && name.ends_with(".json"))
            .map(str::to_owned)
            .collect();
        thread_names.sort_unstable();
        for name in thread_names {
            let mut file = zip.by_name(&name)?;
            if file.size() > MAX_THREAD_BYTES {
                return Err(ImportError::ThreadTooLarge);
            }
            bytes.clear();
            file.by_ref().take(MAX_THREAD_BYTES + 1).read_to_end(&mut bytes)?;
            if bytes.len() as u64 > MAX_THREAD_BYTES {
                return Err(ImportError::ThreadTooLarge);
            }
            threads.push(serde_json::from_slice(&bytes)?);
        }
        if threads.is_empty() {
            return Err(ImportError::Empty);
        }

        let owner = match owner.map(str::trim).filter(|owner| !owner.is_empty()) {
            Some(name) if threads.iter().any(|thread| thread.has_person(name)) => Some(name.to_owned()),
            Some(_) => return Err(ImportError::Owner),
            None => infer_owner(&threads),
        };
        let mut archive = Self::summarize(threads, owner)?;
        for conversation in &mut archive.conversations {
            let Some(message) = &mut conversation.first else {
                continue;
            };
            if message.is_unsent {
                continue;
            }
            for path in message.media_paths.drain(..) {
                let image = if let Some(&content_type) = images_by_path.get(&path) {
                    Some(ArchiveImage { path, content_type })
                } else if path.contains("://") {
                    None
                } else {
                    let basename = path.rsplit('/').next().unwrap_or(&path);
                    images_by_name.get(basename).and_then(Clone::clone)
                };
                if let Some(image) = image {
                    conversation.images.push(image);
                }
            }
            message.images = conversation.images.len();
        }
        Ok(archive)
    }

    fn summarize(threads: Vec<ExportThread>, owner: Option<String>) -> Result<Self, ImportError> {
        let mut archive = Self {
            owner,
            ..Self::default()
        };
        let mut archive_days = HashSet::new();
        let mut month_names = HashMap::new();

        for (id, thread) in threads.into_iter().enumerate() {
            let name = if thread.thread_name.trim().is_empty() {
                let names = thread
                    .participants
                    .iter()
                    .filter(|name| Some(name.as_str()) != archive.owner.as_deref())
                    .map(String::as_str)
                    .collect::<Vec<_>>()
                    .join(", ");
                if names.is_empty() {
                    "Unnamed conversation".to_owned()
                } else {
                    names
                }
            } else {
                thread.thread_name
            };
            let mut conversation = Conversation {
                id,
                name,
                participants: thread.participants,
                counts: Counts::default(),
                activity: BTreeMap::new(),
                first: None,
                last: None,
                active_days: 0,
                images: Vec::new(),
            };
            let mut days = HashSet::new();

            for message in thread.messages {
                let date = OffsetDateTime::from_unix_timestamp(message.timestamp.div_euclid(1000))
                    .map_err(|_| ImportError::Timestamp)?
                    .checked_to_offset(BANGKOK)
                    .ok_or(ImportError::Timestamp)?
                    .date();
                let month = month_names
                    .entry(date)
                    .or_insert_with(|| format!("{:04}-{:02}", date.year(), u8::from(date.month())));
                let direction = Direction::from_sender(&message.sender_name, archive.owner.as_deref());
                archive.totals.record(direction);
                conversation.counts.record(direction);
                record_month(&mut archive.activity, month, direction);
                record_month(&mut conversation.activity, month, direction);
                archive_days.insert(date);
                days.insert(date);

                let timestamp = message.timestamp;
                archive.first = Some(archive.first.map_or(timestamp, |first| first.min(timestamp)));
                archive.last = Some(archive.last.map_or(timestamp, |last| last.max(timestamp)));
                conversation.last = Some(conversation.last.map_or(timestamp, |last| last.max(timestamp)));

                if conversation
                    .first
                    .as_ref()
                    .is_none_or(|first| timestamp < first.timestamp)
                {
                    conversation.first = Some(message.into());
                }
            }
            conversation.active_days = days.len();
            archive.conversations.push(conversation);
        }
        archive.active_days = archive_days.len();
        archive.conversations.sort_by_key(|conversation| {
            (
                Reverse(conversation.counts.sent),
                Reverse(conversation.counts.total()),
                conversation.id,
            )
        });
        Ok(archive)
    }
}

fn infer_owner(threads: &[ExportThread]) -> Option<String> {
    let mut appearances = HashMap::new();
    for thread in threads {
        for participant in thread.participants.iter().collect::<HashSet<_>>() {
            if !participant.trim().is_empty() {
                *appearances.entry(participant).or_insert(0_usize) += 1;
            }
        }
    }
    let (name, maximum) = appearances.iter().max_by_key(|(_, count)| *count)?;
    (*maximum > 1 && appearances.values().filter(|count| *count == maximum).count() == 1).then(|| (*name).clone())
}

impl ExportThread {
    fn has_person(&self, name: &str) -> bool {
        self.participants.iter().any(|participant| participant == name)
            || self.messages.iter().any(|message| message.sender_name == name)
    }
}

impl From<ExportMessage> for Message {
    fn from(message: ExportMessage) -> Self {
        Self {
            sender: message.sender_name,
            timestamp: message.timestamp,
            text: message
                .text
                .filter(|text| !message.is_unsent && !text.trim().is_empty()),
            kind: message.kind,
            is_unsent: message.is_unsent,
            images: 0,
            media_paths: message.media.into_iter().map(|media| media.uri).collect(),
        }
    }
}

#[derive(Clone, Copy)]
enum Direction {
    Sent,
    Received,
    Unknown,
}

impl Direction {
    fn from_sender(sender: &str, owner: Option<&str>) -> Self {
        match owner {
            _ if sender.trim().is_empty() => Self::Unknown,
            Some(owner) if sender == owner => Self::Sent,
            Some(_) => Self::Received,
            None => Self::Unknown,
        }
    }
}

impl Counts {
    fn total(&self) -> usize {
        self.sent + self.received + self.other
    }

    fn record(&mut self, direction: Direction) {
        match direction {
            Direction::Sent => self.sent += 1,
            Direction::Received => self.received += 1,
            Direction::Unknown => self.other += 1,
        }
    }
}

fn record_month(activity: &mut Activity, month: &str, direction: Direction) {
    if let Some(counts) = activity.get_mut(month) {
        counts.record(direction);
    } else {
        let mut counts = Counts::default();
        counts.record(direction);
        activity.insert(month.to_owned(), counts);
    }
}

impl ArchiveImage {
    pub(crate) fn read(&self, archive_path: &str) -> Result<Vec<u8>, ImportError> {
        let mut zip = ZipArchive::new(File::open(archive_path)?)?;
        let file = zip.by_name(&self.path)?;
        if file.size() > MAX_IMAGE_BYTES {
            return Err(ImportError::ImageTooLarge);
        }

        let mut bytes = Vec::with_capacity(file.size() as usize);
        file.take(MAX_IMAGE_BYTES + 1).read_to_end(&mut bytes)?;
        if bytes.len() as u64 > MAX_IMAGE_BYTES {
            return Err(ImportError::ImageTooLarge);
        }
        Ok(bytes)
    }
}

fn image_type(path: &str) -> Option<&'static str> {
    match path.rsplit_once('.')?.1.to_ascii_lowercase().as_str() {
        "jpg" | "jpeg" => Some("image/jpeg"),
        "png" => Some("image/png"),
        "gif" => Some("image/gif"),
        "webp" => Some("image/webp"),
        _ => None,
    }
}
