use anyhow::{Context, Result};
use serde::Deserialize;

use crate::net::get;

const API: &str = "https://vocadb.net/api/artists";

#[derive(Deserialize)]
#[serde(rename_all = "camelCase")]
struct Picture {
    url_original: String,
}

#[derive(Deserialize)]
#[serde(rename_all = "camelCase")]
struct Artist {
    main_picture: Picture,
}

fn original_in(artist: &[u8]) -> Result<String> {
    let Artist { main_picture } =
        serde_json::from_slice(artist).context("VocaDB の歌手に元画像が無い")?;
    Ok(main_picture.url_original)
}

pub(crate) fn original_picture(artist: u64) -> Result<String> {
    let url = format!("{API}/{artist}?fields=MainPicture");
    let raw = get(&url).with_context(|| format!("VocaDB の歌手を取れなかった: {url}"))?;
    original_in(&raw)
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn reads_the_address_of_the_original_picture() {
        let artist = br#"{"id":139,"name":"Lily","mainPicture":{"mime":"image/png",
            "urlOriginal":"https://static.vocadb.net/img/Artist/mainOrig/139-27.png",
            "urlThumb":"https://static.vocadb.net/img/Artist/mainThumb/139-27.png"}}"#;
        assert_eq!(
            original_in(artist).unwrap(),
            "https://static.vocadb.net/img/Artist/mainOrig/139-27.png"
        );
    }

    #[test]
    fn fails_for_an_artist_without_a_picture() {
        assert!(original_in(br#"{"id":1,"name":"-"}"#).is_err());
    }
}
