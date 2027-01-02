use anyhow::{Context, Result, ensure};

use crate::number::count;

const PIXELS_PER_BYTE: u32 = 8;
const LONGEST_COPY: usize = 4096;
const OPAQUE: u32 = 255;
const LOSSLESS_ALPHA: u8 = 1;
const HAS_ALPHA: u8 = 0x10;
const RIFF_HEAD: usize = 12;
const NAME_AND_SIZE: usize = 8;

pub struct Mask {
    pub(crate) filled: Vec<bool>,
    pub(crate) columns: u32,
    pub(crate) tile: (u32, u32),
}

type Number = (u32, u32);

const TRANSFORM_FOLLOWS: Number = (1, 1);
const NO_TRANSFORM_FOLLOWS: Number = (0, 1);
const COLOUR_INDEXING: Number = (3, 2);
const TWO_COLOURS: Number = (1, 8);
const BOTH_COLOURS: Number = (0b10, 2);
const NO_COLOUR_CACHE: Number = (0, 1);
const ONE_SET_OF_CODES: Number = (0, 1);

#[derive(Clone, Copy)]
enum Origin {
    Above = 0,
    Left = 1,
}

#[derive(Default)]
struct Bits {
    bytes: Vec<u8>,
    held: u32,
    count: u32,
}

impl Bits {
    fn put(&mut self, (value, count): Number) {
        self.held |= value << self.count;
        self.count += count;
        while self.count >= u8::BITS {
            let [lowest, ..] = self.held.to_le_bytes();
            self.bytes.push(lowest);
            self.held >>= u8::BITS;
            self.count -= u8::BITS;
        }
    }

    fn code(&mut self, (value, count): Number) {
        self.put((value.reverse_bits() >> (u32::BITS - count), count));
    }

    fn end(mut self) -> Vec<u8> {
        self.put((0, self.count.next_multiple_of(u8::BITS) - self.count));
        self.bytes
    }

    fn code_of_zero_only(&mut self) {
        self.put((0b0001, 4));
    }

    fn code_of_zero_and(&mut self, other: u32) {
        self.put((0b0011, 4));
        self.put((other, 8));
    }

    fn code_of_mask(&mut self) {
        const FOUR_BITS: Number = (0b10, 2);
        const FIVE_BITS: Number = (0, 1);
        const UNUSED_RUN: Number = (0b11, 2);
        const LENGTHS_OF_LENGTHS: [u32; 8] = [0, 2, 0, 0, 0, 0, 2, 1];
        self.put((0, 1));
        self.put((count(LENGTHS_OF_LENGTHS.len()) - 4, 4));
        for length in LENGTHS_OF_LENGTHS {
            self.put((length, 3));
        }
        self.put((0, 1));
        self.code(FOUR_BITS);
        for unused in [138, 116] {
            self.code(UNUSED_RUN);
            self.put((unused - 11, 7));
        }
        self.code(FOUR_BITS);
        for _ in 0..20 {
            self.code(FIVE_BITS);
        }
        for _ in 0..4 {
            self.code(FOUR_BITS);
        }
    }

    fn literal(&mut self, opaque: bool) {
        self.code((u32::from(opaque), 4));
    }

    fn copies(&mut self, length: usize, origin: Origin) {
        let mut left = length;
        while left > 0 {
            let step = left.min(LONGEST_COPY);
            let value = count(step) - 1;
            let (kind, extra) = if value < 4 {
                (value, 0)
            } else {
                let extra = value.ilog2() - 1;
                (2 * (extra + 1) + (value >> extra & 1), extra)
            };
            if kind < 20 {
                self.code((12 + kind, 5));
            } else {
                self.code((kind - 18, 4));
            }
            self.put((value & ((1 << extra) - 1), extra));
            self.put((origin as u32, 1));
            left -= step;
        }
    }
}

impl Mask {
    fn chunk(&self) -> Vec<u8> {
        let mut bits = Bits {
            bytes: vec![LOSSLESS_ALPHA],
            ..Bits::default()
        };
        bits.put(TRANSFORM_FOLLOWS);
        bits.put(COLOUR_INDEXING);
        bits.put(TWO_COLOURS);
        bits.put(NO_COLOUR_CACHE);
        bits.code_of_zero_and(OPAQUE);
        for _ in 0..4 {
            bits.code_of_zero_only();
        }
        bits.put(BOTH_COLOURS);
        bits.put(NO_TRANSFORM_FOLLOWS);
        bits.put(NO_COLOUR_CACHE);
        bits.put(ONE_SET_OF_CODES);
        bits.code_of_mask();
        for _ in 0..3 {
            bits.code_of_zero_only();
        }
        bits.code_of_zero_and(Origin::Left as u32);
        let columns = self.columns as usize;
        let tile = (self.tile.0 / PIXELS_PER_BYTE) as usize;
        let tile_rows = self.tile.1 as usize;
        let line = columns * tile;
        let mut above = 0;
        let mut before: Option<&[bool]> = None;
        for row in self.filled.chunks(columns) {
            if before == Some(row) {
                above += line * tile_rows;
                continue;
            }
            bits.copies(above, Origin::Above);
            for run in row.chunk_by(|left, right| left == right) {
                bits.literal(run[0]);
                bits.copies(run.len() * tile - 1, Origin::Left);
            }
            above = line * (tile_rows - 1);
            before = Some(row);
        }
        bits.copies(above, Origin::Above);
        bits.end()
    }

    pub fn cover(&self, picture: &[u8]) -> Result<Vec<u8>> {
        ensure!(
            self.tile.0.is_multiple_of(PIXELS_PER_BYTE),
            "透明な部分を書けない大きさのタイルである: {:?}",
            self.tile
        );
        let chunks = picture
            .get(RIFF_HEAD..)
            .context("WebP の先頭が欠けている")?;
        let rows = count(self.filled.len()) / self.columns;
        let width = self.columns * self.tile.0 - 1;
        let height = rows * self.tile.1 - 1;
        let mut extended = vec![HAS_ALPHA, 0, 0, 0];
        extended.extend(&width.to_le_bytes()[..3]);
        extended.extend(&height.to_le_bytes()[..3]);
        let mut body = b"WEBP".to_vec();
        for (name, data) in [(b"VP8X", extended), (b"ALPH", self.chunk())] {
            body.extend(name);
            body.extend(count(data.len()).to_le_bytes());
            body.extend(&data);
            body.resize(body.len().next_multiple_of(2), 0);
        }
        body.extend(chunks);
        let mut file = Vec::with_capacity(NAME_AND_SIZE + body.len());
        file.extend(b"RIFF");
        file.extend(count(body.len()).to_le_bytes());
        file.append(&mut body);
        Ok(file)
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    const ROUNDS: usize = 60;
    const TILES: [(u32, u32); 3] = [(16, 9), (48, 27), (160, 90)];
    const PICTURE_QUALITY: f32 = 50.0;

    #[test]
    fn a_sheet_keeps_its_picture_and_is_opaque_only_under_its_tiles() {
        let mut rng = fastrand::Rng::with_seed(3);
        for round in 0..ROUNDS {
            let tile = TILES[round % TILES.len()];
            let (columns, rows) = (rng.u32(1..7), rng.u32(1..6));
            let filled: Vec<bool> = (0..columns * rows).map(|_| rng.bool()).collect();
            let (width, height) = (columns * tile.0, rows * tile.1);
            let colours: Vec<u8> = (0..width * height * 3).map(|_| rng.u8(..)).collect();
            let picture = webp::Encoder::from_rgb(&colours, width, height).encode(PICTURE_QUALITY);
            let mask = Mask {
                filled,
                columns,
                tile,
            };
            let sheet = mask.cover(&picture).unwrap();
            let opaque = webp::Decoder::new(&picture).decode().unwrap();
            let decoded = webp::Decoder::new(&sheet).decode().unwrap();
            let read = image::load_from_memory(&sheet).unwrap().to_rgba8();
            assert_eq!((decoded.width(), decoded.height()), (width, height));
            assert_eq!(read.dimensions(), (width, height));
            for (at, pixel) in decoded.chunks(4).enumerate() {
                let (x, y) = (count(at) % width, count(at) / width);
                let cell = y / tile.1 * columns + x / tile.0;
                let alpha = u8::from(mask.filled[cell as usize]) * 255;
                assert_eq!(pixel[3], alpha);
                assert_eq!(read.get_pixel(x, y).0[3], alpha);
                assert_eq!(pixel[..3], opaque[at * 3..at * 3 + 3]);
            }
        }
    }
}
