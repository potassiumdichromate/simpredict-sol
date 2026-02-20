// programs/simpredict/src/math/fixed_point.rs
//
// Q64.64 fixed-point arithmetic for LMSR calculations.
// All values are stored as u128 where the top 64 bits are the integer part
// and the bottom 64 bits are the fractional part.
//
// Q64.64 range: [0, 2^64 - epsilon]
// Precision:    1/2^64 ≈ 5.4e-20

use crate::errors::SimPredictError;

/// Q64.64 type alias
pub type FP = u128;

/// One in Q64.64: 1.0 = 1 << 64
pub const ONE: FP = 1u128 << 64;

/// Two in Q64.64
pub const TWO: FP = 2u128 << 64;

/// Half in Q64.64: 0.5
pub const HALF: FP = 1u128 << 63;

/// Convert u64 lamports to Q64.64 fixed-point
#[inline(always)]
pub fn from_u64(x: u64) -> FP {
    (x as u128) << 64
}

/// Convert Q64.64 to u64 (truncates fractional part)
#[inline(always)]
pub fn to_u64_floor(x: FP) -> u64 {
    (x >> 64) as u64
}

/// Convert Q64.64 to u64 (rounds to nearest)
#[inline(always)]
pub fn to_u64_round(x: FP) -> u64 {
    let frac = x & ((1u128 << 64) - 1);
    let int_part = (x >> 64) as u64;
    if frac >= (1u128 << 63) {
        int_part.saturating_add(1)
    } else {
        int_part
    }
}

/// Multiply two Q64.64 values: (a * b) >> 64
/// Returns error on overflow
pub fn mul(a: FP, b: FP) -> Result<FP, SimPredictError> {
    // a and b are both Q64.64, so a*b is Q128.128 in a u256-like space
    // We need to shift right by 64 bits
    // Use u256 via two u128 multiplications
    let a_hi = a >> 64;
    let a_lo = a & u64::MAX as u128;
    let b_hi = b >> 64;
    let b_lo = b & u64::MAX as u128;

    // Full 128-bit multiplication keeping track of the result
    // result = (a_hi * b_hi) << 128 + (a_hi * b_lo + a_lo * b_hi) << 64 + a_lo * b_lo
    // We want result >> 64, so:
    // = (a_hi * b_hi) << 64 + (a_hi * b_lo + a_lo * b_hi) + (a_lo * b_lo >> 64)

    let hi_hi = a_hi.checked_mul(b_hi).ok_or(SimPredictError::MathOverflow)?;
    let hi_lo = a_hi.checked_mul(b_lo).ok_or(SimPredictError::MathOverflow)?;
    let lo_hi = a_lo.checked_mul(b_hi).ok_or(SimPredictError::MathOverflow)?;
    let lo_lo = a_lo.checked_mul(b_lo).ok_or(SimPredictError::MathOverflow)?;

    // Check if hi_hi would overflow when shifted
    if hi_hi >> 64 != 0 {
        return Err(SimPredictError::MathOverflow);
    }

    let result = (hi_hi << 64)
        .checked_add(hi_lo)
        .ok_or(SimPredictError::MathOverflow)?
        .checked_add(lo_hi)
        .ok_or(SimPredictError::MathOverflow)?
        .checked_add(lo_lo >> 64)
        .ok_or(SimPredictError::MathOverflow)?;

    Ok(result)
}

/// Divide two Q64.64 values: (a << 64) / b
pub fn div(a: FP, b: FP) -> Result<FP, SimPredictError> {
    if b == 0 {
        return Err(SimPredictError::DivisionByZero);
    }
    // a is Q64.64, we want (a * ONE) / b
    // = (a << 64) / b
    // But a is already shifted, so we need a 256-bit intermediate
    // We compute (a / b) as Q64.64
    // Since a = a_int.a_frac and b = b_int.b_frac,
    // result = a/b in Q64.64

    // Safe approach: split into integer and fractional parts
    // result_int = a / b (integer division in Q64.64 space)
    // For full precision: result = (a << 64) / b but we need 256-bit
    // Approximate using u128 with guard bits when possible

    let a_shifted = a.checked_shl(64);
    match a_shifted {
        Some(shifted) => {
            let result = shifted / b;
            Ok(result)
        }
        None => {
            // Overflow: a is too large to shift; use approximate method
            // result ≈ (a / b) - lose some precision
            let int_part = a / b;
            let rem = a % b;
            let frac = (rem << 64) / b;
            int_part.checked_add(frac).ok_or(SimPredictError::MathOverflow)
        }
    }
}

/// Add two Q64.64 values
pub fn add(a: FP, b: FP) -> Result<FP, SimPredictError> {
    a.checked_add(b).ok_or(SimPredictError::MathOverflow)
}

/// Subtract two Q64.64 values
pub fn sub(a: FP, b: FP) -> Result<FP, SimPredictError> {
    a.checked_sub(b).ok_or(SimPredictError::MathUnderflow)
}

/// Convert fractional basis points to Q64.64
/// e.g., 5000 bps = 0.5 in Q64.64
pub fn from_bps(bps: u64) -> FP {
    // bps / 10000 in Q64.64
    // = (bps << 64) / 10000
    ((bps as u128) << 64) / 10_000u128
}

/// Compute floor(sqrt(x)) where x is Q64.64
/// Returns Q64.64 result
pub fn sqrt(x: FP) -> Result<FP, SimPredictError> {
    if x == 0 {
        return Ok(0);
    }
    // Newton's method for sqrt
    // We compute sqrt(x) where x is Q64.64
    // The actual value is x_real = x / 2^64
    // sqrt(x_real) = sqrt(x) / 2^32
    // In Q64.64: result = sqrt(x_real) * 2^64 = sqrt(x) * 2^32

    // Initial guess: use bit_length to estimate
    let bits = 128 - x.leading_zeros() as u128;
    let mut guess: FP = if bits >= 64 {
        1u128 << ((bits + 64) / 2)
    } else {
        1u128 << ((bits + 64) / 2)
    };

    if guess == 0 {
        guess = ONE;
    }

    // Newton iterations: guess = (guess + x/guess) / 2
    for _ in 0..64 {
        let next = (guess + x / guess) >> 1;
        if next >= guess {
            break;
        }
        guess = next;
    }

    Ok(guess)
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn test_mul() {
        // 2.0 * 3.0 = 6.0
        let two = from_u64(2);
        let three = from_u64(3);
        let result = mul(two, three).unwrap();
        assert_eq!(to_u64_floor(result), 6);
    }

    #[test]
    fn test_div() {
        // 6.0 / 2.0 = 3.0
        let six = from_u64(6);
        let two = from_u64(2);
        let result = div(six, two).unwrap();
        assert_eq!(to_u64_floor(result), 3);
    }
}
