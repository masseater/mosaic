use anyhow::Result;
use rayon::prelude::*;

use crate::matching::{Edge, cheapest_assignment};
use crate::nearest::{Cell, Near, Pool, lanes, nearest};
use crate::number::count;

const CHANCES: usize = 24;
const NEAREST: usize = 300;
const KEPT: usize = 900;
const ROWS_AT_ONCE: usize = 16;
const CHANCE_PENALTY: f64 = 10.0;
const FLOOR: f64 = 1e-6;

struct Row<'run> {
    cell: Cell<'run>,
    near: Near,
    chances: Vec<Edge>,
    edges: Vec<Edge>,
}

impl AsRef<[Edge]> for Row<'_> {
    fn as_ref(&self) -> &[Edge] {
        &self.edges
    }
}

fn chances(row: usize, cell: Cell<'_>, pool: &Pool<'_>) -> Vec<Edge> {
    let mut rng = fastrand::Rng::with_seed(row as u64);
    let mut edges: Vec<Edge> = (0..CHANCES)
        .map(|_| pool.edge(cell, count(rng.usize(0..pool.len()))))
        .collect();
    edges.sort_unstable_by_key(|edge| edge.column);
    edges.dedup_by_key(|edge| edge.column);
    edges
}

impl Row<'_> {
    fn cheapest(&mut self, penalty: &[f64], count: usize) -> f64 {
        self.edges.clear();
        self.edges.extend(
            self.near
                .edges
                .iter()
                .map(|edge| edge.raised(penalty[edge.at()])),
        );
        if count == 0 {
            return f64::NEG_INFINITY;
        }
        let (_, last, _) = self
            .edges
            .select_nth_unstable_by(count - 1, |left, right| left.cost.total_cmp(&right.cost));
        last.cost
    }

    fn offer(&mut self, penalty: &[f64], count: usize, last: f64) {
        self.edges.truncate(count);
        for chance in &self.chances {
            let chance = chance.raised(penalty[chance.at()]);
            let near = &self.edges[..count];
            let offered =
                chance.cost <= last && near.iter().any(|edge| edge.column == chance.column);
            if !offered {
                self.edges.push(chance.raised(CHANCE_PENALTY));
            }
        }
        for edge in &mut self.edges {
            *edge = edge.raised(FLOOR);
        }
        self.edges
            .sort_unstable_by(|left, right| left.cost.total_cmp(&right.cost));
    }
}

fn offer_all(rows: &mut [Row<'_>], pool: &Pool<'_>, penalty: &[f64]) {
    let count = NEAREST.min(pool.len() - 1);
    let narrow = lanes(penalty);
    rows.par_chunks_mut(ROWS_AT_ONCE).for_each(|rows| {
        let mut short = Vec::new();
        for row in rows {
            let last = row.cheapest(penalty, count);
            if last > row.near.beyond {
                short.push(row);
            } else {
                row.offer(penalty, count, last);
            }
        }
        let cells: Vec<Cell<'_>> = short.iter().map(|row| row.cell).collect();
        for (row, near) in short.into_iter().zip(nearest(&cells, pool, &narrow, KEPT)) {
            row.near = near;
            let last = row.cheapest(penalty, count);
            row.offer(penalty, count, last);
        }
    });
}

fn median(mut values: Vec<f64>) -> f64 {
    values.sort_unstable_by(f64::total_cmp);
    match values.len() {
        0 => 0.0,
        odd if !odd.is_multiple_of(2) => values[odd / 2],
        even => f64::midpoint(values[even / 2 - 1], values[even / 2]),
    }
}

pub fn choose_tiles(
    cells: &[Cell<'_>],
    pool: &Pool<'_>,
    variants: usize,
) -> Result<Vec<Vec<usize>>> {
    let unused = lanes(&vec![0.0; pool.len()]);
    let mut rows: Vec<Row<'_>> = cells
        .par_chunks(ROWS_AT_ONCE)
        .enumerate()
        .flat_map_iter(|(part, cells)| {
            let first = part * ROWS_AT_ONCE;
            cells
                .iter()
                .zip(nearest(cells, pool, &unused, KEPT))
                .enumerate()
                .map(move |(at, (&cell, near))| Row {
                    cell,
                    near,
                    chances: chances(first + at, cell, pool),
                    edges: Vec::new(),
                })
        })
        .collect();
    let mut uses = vec![0.0; pool.len()];
    let mut reuse = 0.0;
    let mut chosen = Vec::with_capacity(variants);
    for variant in 0..variants {
        let penalty: Vec<f64> = uses.iter().map(|used| reuse * used).collect();
        offer_all(&mut rows, pool, &penalty);
        let columns = cheapest_assignment(&rows, pool.len())?;
        for column in &columns {
            uses[*column as usize] += 1.0;
        }
        if variant == 0 {
            reuse = median(
                rows.iter()
                    .zip(&columns)
                    .map(|(row, &column)| pool.edge(row.cell, column).cost)
                    .collect(),
            );
        }
        chosen.push(columns.into_iter().map(|column| column as usize).collect());
    }
    Ok(chosen)
}
