use std::env;
use std::fs;
use std::path::{Path, PathBuf};
use std::process::Command;

fn copied(from: &Path, to: &Path) {
    fs::create_dir_all(to).expect("the build directory is writable");
    for entry in fs::read_dir(from).expect("the Blood sources are readable") {
        let source = entry.expect("the Blood sources are readable").path();
        let name = source.file_name().expect("a source file has a name");
        fs::copy(&source, to.join(name)).expect("a Blood source is copied");
    }
}

fn installed(directory: &Path) -> PathBuf {
    directory
        .ancestors()
        .map(|parent| parent.join("node_modules/.bin/blood"))
        .find(|command| command.exists())
        .expect("`vp install` puts blood in node_modules/.bin")
}

fn cache(out: &Path) -> PathBuf {
    let name = out.to_string_lossy().replace(['/', '\\', ':'], "-");
    env::temp_dir().join("mosaic-blood").join(name)
}

fn main() {
    println!("cargo:rerun-if-changed=blood");
    println!("cargo:rerun-if-changed=build.rs");
    let directory = PathBuf::from(env::var_os("CARGO_MANIFEST_DIR").expect("cargo sets it"));
    let out = PathBuf::from(env::var_os("OUT_DIR").expect("cargo sets it"));
    let sources = out.join("blood");
    copied(&directory.join("blood"), &sources);
    let status = Command::new(installed(&directory))
        .args(["build", "--emit", "staticlib", "--release", "--symbols"])
        .args(["--rt-prefix", "mosaic_blood", "-o"])
        .arg(out.join("libmosaic_blood.a"))
        .current_dir(&sources)
        .env("BLOOD_CACHE_DIR", cache(&out))
        .status()
        .expect("blood runs");
    assert!(status.success(), "blood build failed: {status}");
    println!("cargo:rustc-link-search=native={}", out.display());
    println!("cargo:rustc-link-lib=static=mosaic_blood");
}
