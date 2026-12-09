fn main() {
    println!("cargo:rerun-if-env-changed=XHRYZ_TEST_RUNNER");
    if std::env::var("XHRYZ_TEST_RUNNER").is_ok() {
        tauri_build::build();
    } else {
        let windows = tauri_build::WindowsAttributes::new()
            .app_manifest(include_str!("xhryzgames.exe.manifest"));
        let attrs = tauri_build::Attributes::new().windows_attributes(windows);
        tauri_build::try_build(attrs).expect("failed to run tauri-build");
    }
}
