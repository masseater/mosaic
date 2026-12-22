use anyhow::{Context, Result};
use serde::Deserialize;

#[derive(Deserialize)]
#[serde(untagged, rename_all_fields = "camelCase")]
pub(crate) enum Source {
    Vocadb { vocadb_artist_id: u64 },
    Download { url: String, member: Option<String> },
}

#[derive(Deserialize)]
#[serde(rename_all = "camelCase")]
pub(crate) struct Target {
    #[serde(flatten)]
    pub(crate) source: Source,
    #[serde(default)]
    pub(crate) alpha_floor: u8,
}

#[derive(Deserialize, Debug)]
pub(crate) struct OgCrop {
    pub(crate) left: f64,
    pub(crate) top: f64,
    pub(crate) width: f64,
}

#[derive(Deserialize)]
#[serde(rename_all = "camelCase")]
pub(crate) struct Character {
    pub(crate) slug: String,
    pub(crate) name: String,
    pub(crate) vocadb_artist_id: u64,
    pub(crate) targets: Vec<Target>,
    pub(crate) credit: String,
    pub(crate) og: OgCrop,
    pub(crate) variants: usize,
}

pub(crate) fn characters() -> Result<Vec<Character>> {
    serde_json::from_str(include_str!("../../src/characters/characters.json"))
        .context("characters.json を読めなかった")
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn asks_vocadb_for_the_address_of_every_picture_it_hosts() {
        for character in characters().unwrap() {
            for target in character.targets {
                if let Source::Download { url, .. } = target.source {
                    assert!(!url.contains("vocadb.net"), "{}: {url}", character.slug);
                }
            }
        }
    }
}
