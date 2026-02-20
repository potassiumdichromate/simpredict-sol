// programs/simpredict/src/instructions/mod.rs

pub mod buy_shares;
pub mod collect_fees;
pub mod create_market;
pub mod finalize_resolution;
pub mod initialize_protocol;
pub mod pause_market;
pub mod propose_resolution;
pub mod redeem_shares;
pub mod resolve_oracle;

pub use buy_shares::*;
pub use collect_fees::*;
pub use create_market::*;
pub use finalize_resolution::*;
pub use initialize_protocol::*;
pub use pause_market::*;
pub use propose_resolution::*;
pub use redeem_shares::*;
pub use resolve_oracle::*;
