use num_traits::ToPrimitive;

pub fn count(value: usize) -> u32 {
    u32::try_from(value).expect("マスもタイルも u32 に収まる数だけ扱う")
}

pub fn narrow(value: f64) -> f32 {
    value.to_f32().expect("f64 は f32 に丸められる")
}
