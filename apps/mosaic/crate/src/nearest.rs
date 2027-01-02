use crate::image::{BLOCKS, CHANNELS, FEATURES};
use crate::matching::Edge;
use crate::number::narrow;
use crate::pool_entry::Features;

pub type Weights = [f32; BLOCKS];

const LANES: usize = 8;
const GROUPS_IN_CACHE: usize = 64;
const ROUNDING: f64 = 1e-5;

type Lanes = [f32; LANES];
type Group = [Lanes; FEATURES];

pub struct Pool<'run> {
    features: &'run [Features],
    groups: Vec<Group>,
}

impl<'run> Pool<'run> {
    pub fn new(features: &'run [Features]) -> Self {
        let groups = features
            .chunks(LANES)
            .map(|tiles| {
                std::array::from_fn(|feature| {
                    std::array::from_fn(|lane| {
                        tiles.get(lane).map_or(f32::INFINITY, |tile| tile[feature])
                    })
                })
            })
            .collect();
        Self { features, groups }
    }

    pub const fn len(&self) -> usize {
        self.features.len()
    }

    pub fn edge(&self, cell: Cell<'_>, column: u32) -> Edge {
        Edge {
            cost: cell.distance(&self.features[column as usize]),
            column,
        }
    }
}

#[derive(Clone, Copy)]
pub struct Cell<'run> {
    pub(crate) features: &'run Features,
    pub(crate) weights: &'run Weights,
}

impl Cell<'_> {
    pub fn distance(self, tile: &Features) -> f64 {
        let (cell, _) = self.features.as_chunks::<CHANNELS>();
        let (tile, _) = tile.as_chunks::<CHANNELS>();
        cell.iter()
            .zip(tile)
            .zip(self.weights)
            .map(|((cell, tile), weight)| {
                let apart =
                    |channel: usize| (f64::from(cell[channel]) - f64::from(tile[channel])).powi(2);
                (apart(0) + apart(1) + apart(2)) * f64::from(*weight)
            })
            .sum()
    }

    #[inline]
    fn distances(self, group: &Group) -> Lanes {
        let mut total = [0.0; LANES];
        let (blocks, _) = group.as_chunks::<CHANNELS>();
        let (cell, _) = self.features.as_chunks::<CHANNELS>();
        for ((block, cell), weight) in blocks.iter().zip(cell).zip(self.weights) {
            let mut sum = [0.0; LANES];
            for (tiles, value) in block.iter().zip(cell) {
                for (sum, tile) in sum.iter_mut().zip(tiles) {
                    let apart = value - tile;
                    *sum += apart * apart;
                }
            }
            for (total, sum) in total.iter_mut().zip(sum) {
                *total += sum * weight;
            }
        }
        total
    }
}

#[derive(Clone, Copy, PartialEq, Eq, PartialOrd, Ord)]
struct Found(u64);

impl Found {
    fn new(cost: f32, column: usize) -> Self {
        Self(u64::from(cost.to_bits()) << 32 | column as u64)
    }

    const fn cost(self) -> f32 {
        let [first, second, third, fourth, ..] = self.0.to_be_bytes();
        f32::from_bits(u32::from_be_bytes([first, second, third, fourth]))
    }

    const fn column(self) -> u32 {
        let [.., first, second, third, fourth] = self.0.to_be_bytes();
        u32::from_be_bytes([first, second, third, fourth])
    }
}

struct Kept {
    found: Vec<Found>,
    limit: f32,
}

impl Kept {
    fn cut(&mut self, keep: usize) {
        if self.found.len() > keep {
            let (_, last, _) = self.found.select_nth_unstable(keep - 1);
            self.limit = last.cost();
            self.found.truncate(keep);
        }
    }
}

pub struct Near {
    pub(crate) edges: Vec<Edge>,
    pub(crate) beyond: f64,
}

pub fn nearest(cells: &[Cell<'_>], pool: &Pool<'_>, penalty: &[Lanes], keep: usize) -> Vec<Near> {
    let mut kept: Vec<Kept> = cells
        .iter()
        .map(|_| Kept {
            found: Vec::with_capacity(2 * keep + LANES),
            limit: f32::INFINITY,
        })
        .collect();
    for (part, (groups, extra)) in pool
        .groups
        .chunks(GROUPS_IN_CACHE)
        .zip(penalty.chunks(GROUPS_IN_CACHE))
        .enumerate()
    {
        let first = part * GROUPS_IN_CACHE * LANES;
        for (cell, kept) in cells.iter().zip(&mut kept) {
            for (at, (group, extra)) in groups.iter().zip(extra).enumerate() {
                let mut costs = cell.distances(group);
                for (cost, extra) in costs.iter_mut().zip(extra) {
                    *cost += extra;
                }
                if costs.into_iter().fold(f32::INFINITY, f32::min) < kept.limit {
                    for (lane, cost) in costs.into_iter().enumerate() {
                        if cost < kept.limit {
                            kept.found.push(Found::new(cost, first + at * LANES + lane));
                        }
                    }
                    if kept.found.len() >= 2 * keep {
                        kept.cut(keep);
                    }
                }
            }
        }
    }
    cells
        .iter()
        .zip(kept)
        .map(|(cell, mut kept)| {
            kept.cut(keep);
            Near {
                beyond: f64::from(kept.limit) * (1.0 - ROUNDING),
                edges: kept
                    .found
                    .iter()
                    .map(|found| pool.edge(*cell, found.column()))
                    .collect(),
            }
        })
        .collect()
}

pub fn lanes(values: &[f64]) -> Vec<Lanes> {
    values
        .chunks(LANES)
        .map(|part| std::array::from_fn(|lane| part.get(lane).map_or(0.0, |value| narrow(*value))))
        .collect()
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::number::count;

    const TILES: usize = 300;
    const KEEP: usize = 40;

    #[test]
    fn keeps_the_cheapest_tiles_and_a_bound_below_every_other_one() {
        let mut rng = fastrand::Rng::with_seed(5);
        let mut features = || std::array::from_fn(|_| rng.f32());
        let tiles: Vec<Features> = (0..TILES).map(|_| features()).collect();
        let cells: Vec<Features> = (0..KEEP).map(|_| features()).collect();
        let weights: Weights = std::array::from_fn(|block| {
            f32::from(u8::try_from(block).unwrap()) / f32::from(u8::try_from(BLOCKS).unwrap())
        });
        let cells: Vec<Cell<'_>> = cells
            .iter()
            .map(|features| Cell {
                features,
                weights: &weights,
            })
            .collect();
        let penalty: Vec<f64> = (0..TILES).map(|tile| f64::from(count(tile % 3))).collect();
        let pool = Pool::new(&tiles);
        for (cell, near) in cells
            .iter()
            .zip(nearest(&cells, &pool, &lanes(&penalty), KEEP))
        {
            let mut costs: Vec<Edge> = (0..count(TILES))
                .map(|column| pool.edge(*cell, column).raised(penalty[column as usize]))
                .collect();
            costs.sort_by(|left, right| left.cost.total_cmp(&right.cost));
            let mut kept: Vec<u32> = near.edges.iter().map(|edge| edge.column).collect();
            let mut cheapest: Vec<u32> = costs[..KEEP].iter().map(|edge| edge.column).collect();
            kept.sort_unstable();
            cheapest.sort_unstable();
            assert_eq!(kept, cheapest);
            assert!(near.beyond <= costs[KEEP].cost && near.beyond > costs[KEEP - 2].cost);
        }
    }

    #[test]
    fn a_pool_smaller_than_what_is_kept_has_nothing_beyond() {
        let tiles = [[0.5; FEATURES]; 3];
        let cell = Cell {
            features: &[0.0; FEATURES],
            weights: &[1.0; BLOCKS],
        };
        let near = nearest(&[cell], &Pool::new(&tiles), &lanes(&[0.0; 3]), KEEP);
        assert_eq!(near[0].edges.len(), 3);
        assert!(near[0].beyond.is_infinite());
    }
}
