use std::io::Cursor;

use app::archive::Archive;
use serde_json::json;
use zip::{ZipWriter, write::SimpleFileOptions};

#[test]
fn counts_messages_by_direction_and_finds_the_earliest_entry_in_bangkok_time() {
    let mut zip = ZipWriter::new(Cursor::new(Vec::new()));
    let fixtures = [
        (
            "Friend_0.json",
            json!({
                "participants": ["Friend", "Owner"],
                "threadName": "Friend",
                "messages": [
                    {"senderName": "Owner", "timestamp": 1767243600000_i64, "text": "Later", "type": "text"},
                    {"senderName": "Friend", "timestamp": 1767202200000_i64, "text": "", "type": "media", "media": [{"uri": "export/photos/image.jpeg"}]},
                    {"senderName": "Owner", "timestamp": 1767204000000_i64, "text": "Reply", "type": "text"}
                ]
            }),
        ),
        (
            "Other_1.json",
            json!({"participants": ["Other", "Owner"], "threadName": "Other", "messages": []}),
        ),
    ];
    for (name, data) in fixtures {
        zip.start_file(name, SimpleFileOptions::default()).unwrap();
        serde_json::to_writer(&mut zip, &data).unwrap();
    }
    zip.start_file("media/image.jpeg", SimpleFileOptions::default())
        .unwrap();
    let data = zip.finish().unwrap();

    let archive = Archive::read(Cursor::new(data.into_inner()), None).unwrap();

    assert_eq!(archive.owner.as_deref(), Some("Owner"));
    assert_eq!(archive.conversations.len(), 2);
    assert_eq!(archive.totals.sent, 2);
    assert_eq!(archive.totals.received, 1);
    let conversation = &archive.conversations[0];
    assert_eq!(conversation.name, "Friend");
    assert_eq!(conversation.first.as_ref().unwrap().kind, "media");
    assert_eq!(conversation.first.as_ref().unwrap().sender, "Friend");
    assert!(conversation.first.as_ref().unwrap().text.is_none());
    assert_eq!(conversation.first.as_ref().unwrap().images, 1);
    assert_eq!(conversation.activity["2026-01"].received, 1);
    assert!(archive.conversations[1].first.is_none());
}
