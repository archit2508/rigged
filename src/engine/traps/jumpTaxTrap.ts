import { TILE_SIZE, type JumpTokenDef, type SimEvent } from '../types.ts';

// ============================================================================
// JUMP TAX (jumpBudget + JUMP_TOKEN + TAX_AUDIT + TOLL_GATE)
// - 100% deterministic 60Hz jump budget gating, empty-jump shrug, and debt tracking
// - Supports honest "+1 JUMP" coins AND evil disguised "TAX AUDIT!! -2" mimic coins
// ============================================================================

export interface JumpTokenState {
  id: string;
  col: number;
  row: number;
  amount: number;
  used: boolean;
  isTaxAudit: boolean;
  auditPenalty: number;
  revealTicks: number; // Counts down from 45 after Tax Audit mimic triggers!
}

export interface JumpTaxPlayerView {
  x: number;
  y: number;
  w: number;
  h: number;
  jumpsRemaining: number | null;
  panic: boolean;
  panicTicks: number;
  smugTicks: number;
}

export function createJumpTokenStates(defs?: readonly JumpTokenDef[]): JumpTokenState[] {
  if (!defs || defs.length === 0) return [];
  return defs.map((d) => ({
    id: d.id,
    col: d.col,
    row: d.row,
    amount: d.amount ?? 1,
    used: false,
    isTaxAudit: Boolean(d.isTaxAudit),
    auditPenalty: d.auditPenalty ?? -2,
    revealTicks: 0,
  }));
}

/**
 * Steps all Jump Tokens & Tax Audit mimics at 60Hz.
 */
export function stepJumpTokens(params: {
  tokens: JumpTokenState[];
  p: JumpTaxPlayerView;
  events: SimEvent[];
}): void {
  const { tokens, p, events } = params;
  if (tokens.length === 0) return;

  for (const tok of tokens) {
    if (tok.revealTicks > 0) tok.revealTicks--;
    if (tok.used) continue;

    const tx = tok.col * TILE_SIZE + 8;
    const ty = tok.row * TILE_SIZE + 8;
    const overlap = p.x < tx + 32 && p.x + p.w > tx && p.y < ty + 32 && p.y + p.h > ty;
    if (!overlap) continue;

    tok.used = true;
    const cx = tx + 16;
    const cy = ty + 16;

    if (!tok.isTaxAudit) {
      if (p.jumpsRemaining !== null) {
        p.jumpsRemaining += tok.amount;
        if (p.jumpsRemaining > 0) {
          p.smugTicks = Math.max(p.smugTicks, 18); // Happy relief smile when regaining jumps!
        }
      }
      events.push({
        type: 'jump_token_collect',
        x: cx,
        y: cy,
        amount: tok.amount,
        remaining: p.jumpsRemaining ?? tok.amount,
      });
    } else {
      tok.revealTicks = 45;
      p.jumpsRemaining = (p.jumpsRemaining ?? 0) + tok.auditPenalty;
      p.panic = true;
      p.panicTicks = Math.max(p.panicTicks, 32);
      events.push({
        type: 'jump_tax_audit',
        x: cx,
        y: cy,
        penalty: tok.auditPenalty,
        remaining: p.jumpsRemaining,
      });
    }
  }
}
