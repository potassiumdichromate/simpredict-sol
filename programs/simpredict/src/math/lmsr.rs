// programs/simpredict/src/math/lmsr.rs
//
// LMSR (Logarithmic Market Scoring Rule) AMM implementation.
// Binary market: YES (outcome 0) and NO (outcome 1).
//
// LMSR cost function: C(q) = b * ln(exp(q_yes/b) + exp(q_no/b))
// Price of YES: p_yes = exp(q_yes/b) / (exp(q_yes/b) + exp(q_no/b))
//
// All arithmetic uses Q64.64 fixed-point via the fixed_point and exp_ln modules.

use crate::errors::SimPredictError;
use crate::constants::*;
use super::fixed_point::*;
use super::exp_ln::*;

/// Compute LMSR cost function C(q_yes, q_no)
/// C(q) = b * ln(exp(q_yes/b) + exp(q_no/b))
///
/// Inputs:
///   q_yes: YES shares in lamports (u64)
///   q_no:  NO shares in lamports (u64)
///   b:     liquidity parameter in lamports (u64)
///
/// Returns: cost in Q64.64 fixed-point (represents lamports)
pub fn lmsr_cost(q_yes: u64, q_no: u64, b: u64) -> Result<FP, SimPredictError> {
    if b == 0 {
        return Err(SimPredictError::DivisionByZero);
    }

    let q_yes_fp = from_u64(q_yes);
    let q_no_fp = from_u64(q_no);
    let b_fp = from_u64(b);

    // Compute q_yes/b and q_no/b in Q64.64
    let yes_over_b = div(q_yes_fp, b_fp)?;
    let no_over_b = div(q_no_fp, b_fp)?;

    // log_sum_exp is more stable: ln(exp(yes/b) + exp(no/b))
    let lse = log_sum_exp(yes_over_b, no_over_b)?;

    // Cost = b * lse
    mul(b_fp, lse)
}

/// Compute the cost of buying `delta` shares of `outcome`
/// Returns the cost in lamports (before fees) as Q64.64
///
/// cost = C(q_yes + delta * (1 if YES else 0), q_no + delta * (1 if NO else 0))
///       - C(q_yes, q_no)
pub fn lmsr_buy_cost(
    q_yes: u64,
    q_no: u64,
    b: u64,
    outcome: u8,
    delta: u64,
) -> Result<FP, SimPredictError> {
    let (new_q_yes, new_q_no) = if outcome == OUTCOME_YES {
        (
            q_yes.checked_add(delta).ok_or(SimPredictError::MathOverflow)?,
            q_no,
        )
    } else {
        (
            q_yes,
            q_no.checked_add(delta).ok_or(SimPredictError::MathOverflow)?,
        )
    };

    let cost_after = lmsr_cost(new_q_yes, new_q_no, b)?;
    let cost_before = lmsr_cost(q_yes, q_no, b)?;

    cost_after.checked_sub(cost_before).ok_or(SimPredictError::MathUnderflow)
}

/// Compute the proceeds of selling `delta` shares of `outcome`
/// Returns the proceeds in lamports as Q64.64 (always non-negative)
pub fn lmsr_sell_proceeds(
    q_yes: u64,
    q_no: u64,
    b: u64,
    outcome: u8,
    delta: u64,
) -> Result<FP, SimPredictError> {
    let (new_q_yes, new_q_no) = if outcome == OUTCOME_YES {
        (
            q_yes.checked_sub(delta).ok_or(SimPredictError::MathUnderflow)?,
            q_no,
        )
    } else {
        (
            q_yes,
            q_no.checked_sub(delta).ok_or(SimPredictError::MathUnderflow)?,
        )
    };

    let cost_before = lmsr_cost(q_yes, q_no, b)?;
    let cost_after = lmsr_cost(new_q_yes, new_q_no, b)?;

    cost_before.checked_sub(cost_after).ok_or(SimPredictError::MathUnderflow)
}

/// Compute current price of YES outcome in Q64.64 (range [0, 1])
/// p_yes = exp(q_yes/b) / (exp(q_yes/b) + exp(q_no/b))
/// Equivalently: p_yes = 1 / (1 + exp((q_no - q_yes)/b))
///
/// Returns price as a fraction in Q64.64 where ONE = 100%
pub fn lmsr_yes_price(q_yes: u64, q_no: u64, b: u64) -> Result<FP, SimPredictError> {
    if b == 0 {
        return Err(SimPredictError::DivisionByZero);
    }

    let b_fp = from_u64(b);

    // Use the difference form for stability:
    // p_yes = 1 / (1 + exp((q_no - q_yes) / b))

    let diff_fp: FP;
    let yes_greater: bool;

    if q_yes >= q_no {
        yes_greater = true;
        diff_fp = div(from_u64(q_yes - q_no), b_fp)?;
    } else {
        yes_greater = false;
        diff_fp = div(from_u64(q_no - q_yes), b_fp)?;
    }

    // exp(|diff|/b)
    let exp_diff = exp_fp(diff_fp)?;

    if yes_greater {
        // p_yes = exp(diff/b) / (1 + exp(diff/b))
        // = 1 / (1 + exp(-diff/b))
        // = exp_diff / (1 + exp_diff)
        let denominator = exp_diff.checked_add(ONE).ok_or(SimPredictError::MathOverflow)?;
        div(exp_diff, denominator)
    } else {
        // q_no > q_yes: p_yes < 0.5
        // p_yes = 1 / (1 + exp(diff/b))
        let denominator = exp_diff.checked_add(ONE).ok_or(SimPredictError::MathOverflow)?;
        div(ONE, denominator)
    }
}

/// Convert Q64.64 price to PRICE_PRECISION units (1e6 = 100%)
pub fn fp_to_price_units(fp_price: FP) -> u64 {
    // fp_price / ONE * PRICE_PRECISION
    // = (fp_price * PRICE_PRECISION) / ONE
    let scaled = fp_price.checked_mul(PRICE_PRECISION as u128)
        .unwrap_or(u128::MAX);
    (scaled >> 64) as u64
}

/// Compute maximum shares purchasable given max_cost lamports
/// Uses binary search over delta
pub fn lmsr_max_shares_for_cost(
    q_yes: u64,
    q_no: u64,
    b: u64,
    outcome: u8,
    max_cost_lamports: u64,
) -> Result<u64, SimPredictError> {
    let max_cost_fp = from_u64(max_cost_lamports);

    let mut lo: u64 = 0;
    let mut hi: u64 = max_cost_lamports * 10; // Upper bound heuristic

    // Binary search
    for _ in 0..64 {
        if lo >= hi {
            break;
        }
        let mid = lo.checked_add(hi)
            .ok_or(SimPredictError::MathOverflow)?
            .checked_div(2)
            .ok_or(SimPredictError::DivisionByZero)?;

        if mid == 0 {
            lo = 1;
            continue;
        }

        let cost = lmsr_buy_cost(q_yes, q_no, b, outcome, mid)?;

        if cost <= max_cost_fp {
            lo = mid + 1;
        } else {
            hi = mid;
        }
    }

    // lo - 1 is the max shares we can afford (or 0 if nothing)
    Ok(lo.saturating_sub(1))
}

/// Verify price circuit breaker: ensure YES price doesn't move more than
/// CIRCUIT_BREAKER_MAX_PRICE_MOVE_BPS basis points in a single trade
pub fn check_circuit_breaker(
    last_yes_price: u64,
    new_yes_price_fp: FP,
) -> Result<(), SimPredictError> {
    let new_yes_price = fp_to_price_units(new_yes_price_fp);

    // Calculate absolute price movement in basis points
    let price_diff = if new_yes_price > last_yes_price {
        new_yes_price - last_yes_price
    } else {
        last_yes_price - new_yes_price
    };

    // Movement in BPS relative to PRICE_PRECISION (1e6)
    let move_bps = (price_diff as u64)
        .checked_mul(10_000)
        .ok_or(SimPredictError::MathOverflow)?
        .checked_div(PRICE_PRECISION)
        .ok_or(SimPredictError::DivisionByZero)?;

    if move_bps > CIRCUIT_BREAKER_MAX_PRICE_MOVE_BPS {
        return Err(SimPredictError::CircuitBreakerTriggered);
    }

    Ok(())
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn test_yes_price_equal_quantities() {
        // When q_yes == q_no, price should be 0.5
        let b = LAMPORTS_PER_SOL * 1000; // 1000 SOL
        let q = LAMPORTS_PER_SOL * 100;  // 100 shares each
        let price = lmsr_yes_price(q, q, b).unwrap();

        // Should be very close to 0.5 = ONE/2
        let expected = HALF;
        let diff = if price > expected { price - expected } else { expected - price };
        // Allow 0.01% error
        assert!(diff < ONE / 10_000, "Price should be ~0.5, got {:?}", to_u64_floor(price));
    }

    #[test]
    fn test_buy_cost_positive() {
        let b = LAMPORTS_PER_SOL * 1000;
        let q_yes = LAMPORTS_PER_SOL * 100;
        let q_no = LAMPORTS_PER_SOL * 100;
        let delta = LAMPORTS_PER_SOL; // buy 1 share

        let cost = lmsr_buy_cost(q_yes, q_no, b, OUTCOME_YES, delta).unwrap();
        assert!(cost > 0, "Cost should be positive");
        assert!(cost < from_u64(delta), "Cost should be less than delta (LMSR bound)");
    }
}
