/* ==========================================================================
   G0515: Cryo Planimeter - Level Definitions & Validator
   Defines all 3 progressive stages with exact grid layouts, targets,
   Frost-Valve gate links, and EMP pulse schedules.

   Map Legend:
     '#' : Solid Cryo Bulkhead Wall (impassable)
     'S' : Safe Boundary / Captured Territory
     'a' : Unclaimed cell in Sector A
     'b' : Unclaimed cell in Sector B
     'c' : Unclaimed cell in Sector C
     'A' : Cryo Core Emitter for Sector A
     'B' : Cryo Core Emitter for Sector B
     'C' : Cryo Core Emitter for Sector C
     'X' : Brittle Frost Fracture (hazard - costs 1 life on contact)
     '1' : Frost-Valve Switch 1 (on Safe tile)
     '2' : Frost-Valve Switch 2 (on Safe tile)
     '3' : Frost-Valve Switch 3 (on Safe tile)
     'g' : Cryo Gate / Pier linked to Valve 1
     'h' : Cryo Gate / Pier linked to Valve 2
     'i' : Cryo Gate / Pier linked to Valve 3
   ========================================================================== */

(function (global) {
  'use strict';

  const LEVELS = [
    {
      id: 1,
      code: 'LVL 1/3',
      name: 'Tutorial Room',
      difficulty: 'Easy',
      diffClass: 'diff-easy',
      description:
        'Learn planimeter movement, Frost-Valve alignment, and exact territory capture while avoiding basic Frost Fractures.',
      timeLimit: 180,
      lives: 3,
      spawn: { r: 6, c: 2 },
      emp: {
        enabled: false,
        interval: 0,
        warningDuration: 0,
        lockDuration: 0
      },
      gateValveMap: {
        g: 1
      },
      valveInitialState: {
        1: false
      },
      targets: [
        { sector: 'A', char: 'a', coreChar: 'A', label: 'Sector A', target: 10, color: '#22d3ee' }
      ],
      hasTutorial: true,
      map: [
        '############',
        '#SSSSSSSSSS#',
        '#SaaaaaaaaS#',
        '#SaXaggAaXS#',
        '#SaaaaaaaaS#',
        '#SaaaaXaaaS#',
        '#SSS1SSSSSS#',
        '############'
      ]
    },
    {
      id: 2,
      code: 'LVL 2/3',
      name: 'Dual Target Challenge',
      difficulty: 'Medium',
      diffClass: 'diff-medium',
      description:
        'Split-lane containment vault with two separate territory targets, dual Frost-Valves, and periodic EMP switch-locking pulses.',
      timeLimit: 120,
      lives: 3,
      spawn: { r: 4, c: 8 },
      emp: {
        enabled: true,
        interval: 14,
        warningDuration: 3.0,
        lockDuration: 6.0
      },
      gateValveMap: {
        g: 1,
        h: 2
      },
      valveInitialState: {
        1: false,
        2: false
      },
      targets: [
        { sector: 'A', char: 'a', coreChar: 'A', label: 'Sector A', target: 10, color: '#22d3ee' },
        { sector: 'B', char: 'b', coreChar: 'B', label: 'Sector B', target: 12, color: '#38bdf8' }
      ],
      hasTutorial: false,
      map: [
        '#################',
        '#SSSSSS###SSSSSS#',
        '#SaaXaS###SbXbbS#',
        '#SaahaS#1#SbbbgS#',
        '#SaaAaSgShSbBbbS#',
        '#SaaXaS#S#SbbXbS#',
        '#SaaaaS#2#SbbbbS#',
        '#SaaaaS###SbbbbS#',
        '#SSSSSS###SSSSSS#',
        '#################'
      ]
    },
    {
      id: 3,
      code: 'LVL 3/3',
      name: 'Tri-Core Cryo Vault',
      difficulty: 'Hard',
      diffClass: 'diff-hard',
      description:
        'Master-level 3-sector cryo matrix with interconnected Frost-Valve piers, dense Frost Fractures, and rapid EMP lock cycles.',
      timeLimit: 150,
      lives: 3,
      spawn: { r: 4, c: 8 },
      emp: {
        enabled: true,
        interval: 11,
        warningDuration: 2.5,
        lockDuration: 7.0
      },
      gateValveMap: {
        g: 1,
        h: 2,
        i: 3
      },
      valveInitialState: {
        1: false,
        2: false,
        3: false
      },
      targets: [
        { sector: 'A', char: 'a', coreChar: 'A', label: 'Sector A', target: 8, color: '#22d3ee' },
        { sector: 'B', char: 'b', coreChar: 'B', label: 'Sector B', target: 8, color: '#38bdf8' },
        { sector: 'C', char: 'c', coreChar: 'C', label: 'Sector C', target: 10, color: '#818cf8' }
      ],
      hasTutorial: false,
      map: [
        '##################',
        '#SSSSSS####SSSSSS#',
        '#SaaXaS####SbXbbS#',
        '#SahaaS#12#SbbibS#',
        '#SaaAaSgSShSbBbbS#',
        '#SaXaaS#3##SbbXbS#',
        '#SSSSSS#i##SSSSSS#',
        '####SSSSSSSSSS####',
        '####SccXccXgcS####',
        '####ScccCccccS####',
        '####ScXccchccS####',
        '####SSSSSSSSSS####',
        '##################'
      ]
    }
  ];

  // Validate maps at startup so any geometry or reachability issue is caught immediately.
  function validateLevels() {
    const dirs = [
      [1, 0], [-1, 0], [0, 1], [0, -1]
    ];

    LEVELS.forEach((lvl) => {
      const rows = lvl.map.length;
      const cols = lvl.map[0].length;
      lvl.map.forEach((row, r) => {
        if (row.length !== cols) {
          throw new Error(`Level ${lvl.id} row ${r} has inconsistent width`);
        }
      });

      lvl.targets.forEach((t) => {
        let corePos = null;
        let totalUnclaimed = 0;
        for (let r = 0; r < rows; r++) {
          for (let c = 0; c < cols; c++) {
            const ch = lvl.map[r][c];
            if (ch === t.coreChar) corePos = { r, c };
            if (ch === t.char) totalUnclaimed++;
          }
        }
        if (!corePos) {
          throw new Error(`Level ${lvl.id} missing core ${t.coreChar}`);
        }
        if (totalUnclaimed < t.target) {
          throw new Error(`Level ${lvl.id} sector ${t.sector} has fewer cells (${totalUnclaimed}) than target (${t.target})`);
        }

        // BFS from core to ensure every unclaimed cell in the sector is initially reachable.
        const visited = new Set([`${corePos.r},${corePos.c}`]);
        const queue = [corePos];
        let reached = 0;
        while (queue.length > 0) {
          const cur = queue.shift();
          for (const [dr, dc] of dirs) {
            const nr = cur.r + dr;
            const nc = cur.c + dc;
            if (nr < 0 || nr >= rows || nc < 0 || nc >= cols) continue;
            const key = `${nr},${nc}`;
            if (visited.has(key)) continue;
            if (lvl.map[nr][nc] === t.char) {
              visited.add(key);
              reached++;
              queue.push({ r: nr, c: nc });
            }
          }
        }
        if (reached !== totalUnclaimed) {
          throw new Error(
            `Level ${lvl.id} sector ${t.sector} reachability mismatch: ${reached}/${totalUnclaimed}`
          );
        }
      });
    });
  }

  validateLevels();
  global.CRYO_LEVELS = LEVELS;
})(window);
