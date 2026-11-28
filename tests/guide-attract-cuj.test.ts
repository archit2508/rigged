import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import {
  HOME_ATTRACT_SKITS,
  HOWTO_SLIDES,
  TRAP_GUIDE_ITEMS,
} from '../src/ui/guide.ts';
import { Simulation } from '../src/engine/simulation.ts';

describe('Home Screen Solo-Hero Attract Skits CUJ', () => {
  it('runs all 4 choreographed solo-hero skits cleanly to their intended outcomes', () => {
    assert.equal(HOME_ATTRACT_SKITS.length, 4);

    const expected = [
      { status: 'dead', requiredEvent: 'ghost_vanish' },
      { status: 'dead', requiredEvent: 'jump' },
      { status: 'dead', requiredEvent: 'spring_boing' },
      { status: 'won', requiredEvent: 'spike_pop' },
    ];

    HOME_ATTRACT_SKITS.forEach((skit, idx) => {
      const sim = new Simulation(skit.room);
      const events = new Set<string>();
      for (let t = 0; t < skit.loopTicks && sim.status === 'playing'; t++) {
        const mask = t >= 12 ? skit.script(t, sim) : 0;
        for (const ev of sim.step(mask)) events.add(ev.type);
      }
      assert.equal(
        sim.status,
        expected[idx].status,
        `Attract Skit ${idx + 1} expected status=${expected[idx].status}, got ${sim.status}`,
      );
      assert.ok(
        events.has(expected[idx].requiredEvent),
        `Attract Skit ${idx + 1} missing event ${expected[idx].requiredEvent} (saw: ${[...events].join(',')})`,
      );
      assert.ok(
        !events.has('door_scurry') && !events.has('anvil_drop'),
        `Attract Skit ${idx + 1} must not spoil Running Door or Ceiling Slam`,
      );
    });
  });
});

describe('How-to-Play & Build Trap Guide CUJs', () => {
  it('includes 3 onboarding steps and explains how to disable Death Ghosts in Step 1', () => {
    assert.equal(HOWTO_SLIDES.length, 3);
    const step1Text = [HOWTO_SLIDES[0].body, ...HOWTO_SLIDES[0].bullets].join(' ').toLowerCase();
    assert.ok(step1Text.includes('ghost'), 'Step 1 should explain Death Ghosts');
    assert.ok(
      step1Text.includes('disable') || step1Text.includes('toggle'),
      'Step 1 must explain how to disable/toggle Ghost Mode',
    );
    const allHowToText = HOWTO_SLIDES.map((s) => `${s.title} ${s.body} ${s.bullets.join(' ')}`).join(' ');
    assert.ok(!/2\.3\s*tiles/i.test(allHowToText), 'How-to-Play should not expose internal physics jargon like 2.3 tiles');
    const appSrc = readFileSync(resolve(process.cwd(), 'src/ui/app.ts'), 'utf8');
    assert.ok(!/1-THUMB/i.test(appSrc), 'How-to-Play controls strip should not show removed 1-THUMB mode');
  });

  it('runs all 10 Builder Trap Guide micro-demos cleanly with visual Build -> Play steps and zero row-number jargon', () => {
    assert.equal(TRAP_GUIDE_ITEMS.length, 10);

    const expectedEvents = [
      'ghost_vanish',
      'door_scurry',
      'anvil_drop',
      'spike_pop',
      'gravity_flip',
      'spring_boing',
      'pop_wall',
      'fake_exit_betray',
      'dart_fire',
      'controls_flip',
    ];

    TRAP_GUIDE_ITEMS.forEach((trap, idx) => {
      assert.ok(trap.buildSteps.length >= 1, `Trap Guide "${trap.name}" must animate visual buildSteps`);
      assert.ok(
        !/row\s+\d/i.test(`${trap.tagline} ${trap.detail} ${trap.buildSteps.map((s) => s.label).join(' ')}`),
        `Trap Guide "${trap.name}" must not expose internal row numbers to players`,
      );

      const sim = new Simulation(trap.room);
      const events = new Set<string>();
      for (let t = 0; t < trap.loopTicks && sim.status === 'playing'; t++) {
        const mask = t >= 8 ? trap.script(t, sim) : 0;
        for (const ev of sim.step(mask)) events.add(ev.type);
      }
      assert.ok(
        events.has(expectedEvents[idx]),
        `Trap Guide "${trap.name}" missing event "${expectedEvents[idx]}" (saw: ${[...events].join(',')})`,
      );
    });
  });
});
