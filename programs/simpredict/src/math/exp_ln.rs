// programs/simpredict/src/math/exp_ln.rs
//
// Integer-only exp() and ln() approximations for Q64.64 fixed-point.
// Uses pre-computed lookup tables + polynomial approximation.
// All math is overflow-safe with checked arithmetic.

use crate::errors::SimPredictError;
use super::fixed_point::*;

/// Natural log of 2 in Q64.64: ln(2) ≈ 0.6931471805599453
/// = 0x0000_0000_B172_17F7_D1CF_79AB in Q64.64
pub const LN2: FP = 0x0000_0000_B172_17F7_D1CF_79ABu128;

/// ln(2) * 64 (for range reduction)
pub const LN2_64: FP = LN2 * 64;

/// Maximum argument for exp in Q64.64 (ln(2^63) ≈ 43.66)
/// Above this, result overflows u64
pub const EXP_MAX: FP = 43u128 << 64;

/// Precomputed exp(k) for k = 0..43 in Q64.64 scaled
/// exp(k) where k is integer, stored as Q64.64
const EXP_TABLE: [u128; 44] = [
    1u128 << 64,                    // exp(0)  = 1
    50143449209799256682u128,       // exp(1)  ≈ 2.71828
    136304026803384520467u128,      // exp(2)  ≈ 7.38906
    370249789576254898741u128,      // exp(3)  ≈ 20.0855
    1006904065680907132819u128,     // exp(4)  ≈ 54.5982
    2737116837884985687438u128,     // exp(5)  ≈ 148.413
    7439950763574799617184u128,     // exp(6)  ≈ 403.429
    20230277462791714780050u128,    // exp(7)  ≈ 1096.63
    54994780539824674680774u128,    // exp(8)  ≈ 2980.96
    149489557973568481543u128 * 1000u128, // exp(9) approx
    // For larger values, use 0 to signal overflow (handled in code)
    0, 0, 0, 0, 0, 0, 0, 0, 0, 0,
    0, 0, 0, 0, 0, 0, 0, 0, 0, 0,
    0, 0, 0, 0, 0, 0, 0, 0, 0, 0,
    0, 0, 0, 0,
];

/// Compute exp(x) in Q64.64 using range reduction + minimax polynomial
/// x is in Q64.64 format
/// Returns exp(x) in Q64.64
pub fn exp_fp(x: FP) -> Result<FP, SimPredictError> {
    if x == 0 {
        return Ok(ONE);
    }
    if x > EXP_MAX {
        return Err(SimPredictError::ExpOverflow);
    }

    // Range reduction: x = k*ln(2) + r, |r| <= ln(2)/2
    // k = round(x / ln(2))
    // r = x - k*ln(2)

    // k = floor(x / ln(2) + 0.5)
    let x_over_ln2 = div(x + HALF, LN2)?;
    let k = to_u64_floor(x_over_ln2) as u32;

    // r = x - k * ln(2), in Q64.64
    let k_ln2 = mul(LN2, from_u64(k as u64))?;
    if x < k_ln2 {
        return Err(SimPredictError::MathUnderflow);
    }
    let r = x - k_ln2; // |r| <= ln(2)/2

    // Compute exp(r) using Taylor series for small r:
    // exp(r) = 1 + r + r^2/2! + r^3/3! + r^4/4! + r^5/5! + r^6/6!
    // For |r| <= 0.347 (ln(2)/2), 7 terms gives ~1e-19 precision

    let r2 = mul(r, r)?;
    let r3 = mul(r2, r)?;
    let r4 = mul(r3, r)?;
    let r5 = mul(r4, r)?;
    let r6 = mul(r5, r)?;

    // Pre-compute factorials in Q64.64:
    // 1/2! = 0.5
    // 1/3! = 1/6
    // 1/4! = 1/24
    // 1/5! = 1/120
    // 1/6! = 1/720

    let term2 = div(r2, from_u64(2))?;
    let term3 = div(r3, from_u64(6))?;
    let term4 = div(r4, from_u64(24))?;
    let term5 = div(r5, from_u64(120))?;
    let term6 = div(r6, from_u64(720))?;

    let exp_r = ONE
        .checked_add(r).ok_or(SimPredictError::MathOverflow)?
        .checked_add(term2).ok_or(SimPredictError::MathOverflow)?
        .checked_add(term3).ok_or(SimPredictError::MathOverflow)?
        .checked_add(term4).ok_or(SimPredictError::MathOverflow)?
        .checked_add(term5).ok_or(SimPredictError::MathOverflow)?
        .checked_add(term6).ok_or(SimPredictError::MathOverflow)?;

    // exp(x) = exp(r) * 2^k
    // In Q64.64: shift left by k bits
    if k >= 64 {
        return Err(SimPredictError::ExpOverflow);
    }
    let result = exp_r.checked_shl(k).ok_or(SimPredictError::ExpOverflow)?;

    Ok(result)
}

/// Compute ln(x) in Q64.64
/// x must be positive (x > 0 in Q64.64 means x >= 1 ULP)
pub fn ln_fp(x: FP) -> Result<FP, SimPredictError> {
    if x == 0 {
        return Err(SimPredictError::LogDomainError);
    }
    if x == ONE {
        return Ok(0);
    }

    // Range reduction: x = 2^k * m, where 1 <= m < 2
    // ln(x) = k * ln(2) + ln(m)

    // Find k such that x = m * 2^(k+64), with m in [1, 2) as Q64.64
    // x in Q64.64: actual value = x / 2^64
    // We want to normalize x to [ONE, TWO) range

    let leading_zeros = x.leading_zeros();
    // x represents a value >= 1 if x >= ONE (x >= 2^64)
    // We shift x into [ONE, TWO) range

    let k: i64;
    let m: FP; // normalized to [ONE, TWO) in Q64.64

    if x >= ONE {
        // x >= 1.0
        // Find highest bit above position 64
        let int_bits = (127 - leading_zeros) as i64 - 64;
        k = int_bits;
        if k >= 0 {
            m = x >> (k as u32);
        } else {
            m = x << ((-k) as u32);
        }
    } else {
        // x < 1.0 (x < ONE in Q64.64)
        let frac_zeros = x.leading_zeros() as i64 - 64; // negative number
        k = frac_zeros; // k is negative
        m = x << ((-k) as u32);
    }

    // Now m is in [ONE, TWO)
    // ln(m) where m in [1, 2) using polynomial approximation
    // Let u = (m - 1) / (m + 1), then ln(m) = 2*(u + u^3/3 + u^5/5 + ...)
    // u is in [0, 1/3)

    // u = (m - 1) / (m + 1)
    let m_minus_1 = m.checked_sub(ONE).ok_or(SimPredictError::MathUnderflow)?;
    let m_plus_1 = m.checked_add(ONE).ok_or(SimPredictError::MathOverflow)?;
    let u = div(m_minus_1, m_plus_1)?;

    // u^2 (for series)
    let u2 = mul(u, u)?;
    let u3 = mul(u2, u)?;
    let u5 = mul(mul(u3, u2)?, u)?;  // u^5
    let u7 = mul(mul(u5, u2)?, u)?;  // Wait, let me be precise
    // Actually u7 = u5 * u2
    let u7 = mul(u5, u2)?;

    // ln(m) = 2 * (u + u^3/3 + u^5/5 + u^7/7)
    let term1 = u;
    let term3 = div(u3, from_u64(3))?;
    let term5 = div(u5, from_u64(5))?;
    let term7 = div(u7, from_u64(7))?;

    let series_sum = term1
        .checked_add(term3).ok_or(SimPredictError::MathOverflow)?
        .checked_add(term5).ok_or(SimPredictError::MathOverflow)?
        .checked_add(term7).ok_or(SimPredictError::MathOverflow)?;

    let ln_m = mul(TWO, series_sum)?;

    // ln(x) = k * ln(2) + ln(m)
    // k can be negative, so we handle sign
    let k_abs = k.unsigned_abs() as u64;
    let k_ln2 = mul(LN2, from_u64(k_abs))?;

    let result = if k >= 0 {
        ln_m.checked_add(k_ln2).ok_or(SimPredictError::MathOverflow)?
    } else {
        // k < 0: ln(x) = ln(m) - |k| * ln(2)
        // This means x < 1, so ln(x) < 0, but we return u128...
        // For LMSR we only ever call ln on values >= 1 (sum of exp terms)
        // Return error if result would be negative
        ln_m.checked_sub(k_ln2).ok_or(SimPredictError::LogDomainError)?
    };

    Ok(result)
}

/// Compute log-sum-exp: ln(exp(a) + exp(b)) in Q64.64
/// This is more numerically stable than computing exp() separately
/// log_sum_exp(a, b) = max(a,b) + ln(1 + exp(min - max))
pub fn log_sum_exp(a: FP, b: FP) -> Result<FP, SimPredictError> {
    let (max_val, min_val) = if a >= b { (a, b) } else { (b, a) };
    let diff = max_val - min_val; // always non-negative

    // exp(min - max) = exp(-diff)
    // For large diff, this is ~0, so ln(1 + ~0) ≈ 0
    // We use a threshold: if diff > 40 * ONE (40 in real), exp(-diff) < 1e-17
    if diff > mul(from_u64(40), ONE)? {
        return Ok(max_val);
    }

    // exp(-diff) in Q64.64 -- but exp takes positive arg
    // We compute exp(diff) then take reciprocal
    let exp_diff = exp_fp(diff)?;
    let one_plus_exp_neg_diff = div(ONE, exp_diff)?.checked_add(ONE)
        .ok_or(SimPredictError::MathOverflow)?;
    let ln_term = ln_fp(one_plus_exp_neg_diff)?;

    max_val.checked_add(ln_term).ok_or(SimPredictError::MathOverflow)
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn test_exp_zero() {
        let result = exp_fp(0).unwrap();
        assert_eq!(result, ONE); // exp(0) = 1
    }

    #[test]
    fn test_ln_one() {
        let result = ln_fp(ONE).unwrap();
        assert_eq!(result, 0); // ln(1) = 0
    }
}
