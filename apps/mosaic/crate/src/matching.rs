use std::cmp::Ordering;
use std::collections::BinaryHeap;

use anyhow::{Result, bail};

use crate::number::count;

const FREE: u32 = u32::MAX;
const BIDS_PER_ROW: usize = 40;

#[derive(Clone, Copy, Debug)]
pub struct Edge {
    pub(crate) cost: f64,
    pub(crate) column: u32,
}

impl Edge {
    pub const fn at(self) -> usize {
        self.column as usize
    }

    pub const fn raised(self, by: f64) -> Self {
        Self {
            cost: self.cost + by,
            column: self.column,
        }
    }
}

struct Reached {
    distance: f64,
    column: u32,
}

impl PartialEq for Reached {
    fn eq(&self, other: &Self) -> bool {
        self.cmp(other) == Ordering::Equal
    }
}

impl Eq for Reached {}

impl PartialOrd for Reached {
    fn partial_cmp(&self, other: &Self) -> Option<Ordering> {
        Some(self.cmp(other))
    }
}

impl Ord for Reached {
    fn cmp(&self, other: &Self) -> Ordering {
        other
            .distance
            .total_cmp(&self.distance)
            .then_with(|| other.column.cmp(&self.column))
    }
}

#[derive(Clone, Copy)]
struct Column {
    price: f64,
    distance: f64,
    row: u32,
    parent: u32,
    settled: bool,
}

struct Search<'rows, Row> {
    rows: &'rows [Row],
    row_price: Vec<f64>,
    column_of: Vec<u32>,
    columns: Vec<Column>,
    touched: Vec<u32>,
    heap: BinaryHeap<Reached>,
    best: f64,
    sink: u32,
}

enum Bid {
    Took { outbid: u32 },
    Tied,
}

impl<'rows, Row: AsRef<[Edge]>> Search<'rows, Row> {
    fn new(rows: &'rows [Row], columns: usize) -> Self {
        Self {
            rows,
            row_price: vec![0.0; rows.len()],
            column_of: vec![FREE; rows.len()],
            columns: vec![
                Column {
                    price: 0.0,
                    distance: f64::INFINITY,
                    row: FREE,
                    parent: FREE,
                    settled: false,
                };
                columns
            ],
            touched: Vec::new(),
            heap: BinaryHeap::new(),
            best: f64::INFINITY,
            sink: FREE,
        }
    }

    fn edges(&self, row: u32) -> &'rows [Edge] {
        self.rows[row as usize].as_ref()
    }

    fn bid(&mut self, row: u32) -> Bid {
        let (mut first, mut second, mut taken) = (f64::INFINITY, f64::INFINITY, FREE);
        for edge in self.edges(row) {
            if edge.cost >= second {
                break;
            }
            let cost = edge.cost - self.columns[edge.at()].price;
            if cost < first {
                (first, second, taken) = (cost, first, edge.column);
            } else if cost < second {
                second = cost;
            }
        }
        if second.is_infinite() {
            return Bid::Tied;
        }
        let column = &mut self.columns[taken as usize];
        let outbid = column.row;
        if outbid != FREE && first >= second {
            return Bid::Tied;
        }
        column.price -= second - first;
        column.row = row;
        self.row_price[row as usize] = second;
        self.column_of[row as usize] = taken;
        if outbid != FREE {
            self.column_of[outbid as usize] = FREE;
        }
        Bid::Took { outbid }
    }

    fn relax(&mut self, row: u32, base: f64) {
        let price = self.row_price[row as usize];
        for edge in self.edges(row) {
            let least = base + (edge.cost - price);
            if least >= self.best {
                break;
            }
            let column = &mut self.columns[edge.at()];
            let distance = least - column.price;
            if column.settled || distance >= column.distance || distance >= self.best {
                continue;
            }
            if column.distance.is_infinite() {
                self.touched.push(edge.column);
            }
            column.distance = distance;
            column.parent = row;
            if column.row == FREE {
                (self.best, self.sink) = (distance, edge.column);
            } else {
                self.heap.push(Reached {
                    distance,
                    column: edge.column,
                });
            }
        }
    }

    fn shortest_path(&mut self, start: u32) -> Result<()> {
        self.heap.clear();
        (self.best, self.sink) = (f64::INFINITY, FREE);
        self.relax(start, 0.0);
        while let Some(Reached { distance, column }) = self.heap.pop() {
            if distance >= self.best {
                break;
            }
            let reached = &mut self.columns[column as usize];
            if reached.settled || distance > reached.distance {
                continue;
            }
            reached.settled = true;
            let row = reached.row;
            self.relax(row, distance);
        }
        if self.sink == FREE {
            bail!("行 {start} に割り当てられる列が残っていない");
        }
        Ok(())
    }

    fn augment(&mut self, start: u32) -> Result<()> {
        self.shortest_path(start)?;
        for column in &self.touched {
            let column = &mut self.columns[*column as usize];
            if column.settled {
                let slack = self.best - column.distance;
                self.row_price[column.row as usize] += slack;
                column.price -= slack;
            }
            column.distance = f64::INFINITY;
            column.settled = false;
        }
        self.touched.clear();
        self.row_price[start as usize] += self.best;
        let mut taken = self.sink;
        loop {
            let column = &mut self.columns[taken as usize];
            let row = column.parent;
            column.row = row;
            let before = std::mem::replace(&mut self.column_of[row as usize], taken);
            if row == start {
                return Ok(());
            }
            taken = before;
        }
    }
}

pub fn cheapest_assignment<Row: AsRef<[Edge]>>(rows: &[Row], columns: usize) -> Result<Vec<u32>> {
    let mut search = Search::new(rows, columns);
    let mut left = Vec::new();
    let mut bids = rows.len() * BIDS_PER_ROW;
    for start in 0..count(rows.len()) {
        let mut row = start;
        while row != FREE {
            if bids == 0 {
                left.push(row);
                break;
            }
            bids -= 1;
            match search.bid(row) {
                Bid::Took { outbid } => row = outbid,
                Bid::Tied => {
                    left.push(row);
                    break;
                }
            }
        }
    }
    for row in left {
        search.augment(row)?;
    }
    Ok(search.column_of)
}

#[cfg(test)]
mod tests {
    use super::*;

    const FINE: u32 = 1000;
    const FULL_OF_TIES: u32 = 4;

    fn cost_of(edges: &[Edge], column: u32) -> Option<f64> {
        edges
            .iter()
            .find(|edge| edge.column == column)
            .map(|edge| edge.cost)
    }

    fn tried(rows: &[Vec<Edge>], columns: u32, taken: u32) -> Option<f64> {
        let Some((edges, rest)) = rows.split_first() else {
            return Some(0.0);
        };
        (0..columns)
            .filter(|column| taken >> column & 1 == 0)
            .filter_map(|column| {
                Some(cost_of(edges, column)? + tried(rest, columns, taken | 1 << column)?)
            })
            .reduce(f64::min)
    }

    fn sparse(rng: &mut fastrand::Rng, rows: usize, columns: u32, costs: u32) -> Vec<Vec<Edge>> {
        let mut edges = || {
            let mut edges: Vec<Edge> = (0..columns)
                .map(|column| Edge {
                    cost: f64::from(rng.u32(0..costs)) / 10.0,
                    column,
                })
                .filter(|edge| edge.cost > f64::from(edge.column % 3))
                .collect();
            edges.sort_by(|left, right| left.cost.total_cmp(&right.cost));
            edges
        };
        (0..rows).map(|_| edges()).collect()
    }

    #[test]
    fn finds_the_cheapest_total_of_every_small_sparse_graph() {
        let mut rng = fastrand::Rng::with_seed(7);
        let mut solved = 0;
        for round in 0..600 {
            let rows = rng.usize(1..6);
            let columns = rng.u32(count(rows)..8);
            let costs = if round % 2 == 0 { FINE } else { FULL_OF_TIES };
            let graph = sparse(&mut rng, rows, columns, costs);
            let found = cheapest_assignment(&graph, columns as usize);
            let Some(best) = tried(&graph, columns, 0) else {
                assert!(found.is_err());
                continue;
            };
            let chosen = found.unwrap();
            let taken = chosen
                .iter()
                .fold(0_u32, |taken, column| taken | 1 << column);
            assert_eq!(taken.count_ones() as usize, rows);
            let total: f64 = graph
                .iter()
                .zip(&chosen)
                .map(|(edges, column)| cost_of(edges, *column).unwrap())
                .sum();
            assert!((total - best).abs() < 1e-9);
            solved += 1;
        }
        assert!(solved > 300);
    }

    #[test]
    fn fails_when_two_rows_can_only_take_the_same_column() {
        let only = vec![Edge {
            cost: 1.0,
            column: 0,
        }];
        assert!(cheapest_assignment(&[only.clone(), only], 2).is_err());
    }
}
