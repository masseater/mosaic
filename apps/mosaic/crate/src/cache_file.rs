use std::fs;
use std::path::Path;

use anyhow::Result;

pub fn write(path: &Path, data: &[u8]) -> Result<()> {
    if let Some(parent) = path.parent() {
        fs::create_dir_all(parent)?;
    }
    let draft = path.with_extension("tmp");
    fs::write(&draft, data)?;
    fs::rename(draft, path)?;
    Ok(())
}
