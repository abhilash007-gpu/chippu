'use strict';

(function () {
  const EYE_MAP = {
    "avocado":  {
                    "w":  224,
                    "h":  266,
                    "face":  "#ede470",
                    "l":  [
                              76,
                              99,
                              17,
                              22
                          ],
                    "r":  [
                              128,
                              99,
                              17,
                              22
                          ]
                },
    "bee":  {
                "w":  224,
                "h":  240,
                "face":  "#fbcd55",
                "l":  [
                          71,
                          91,
                          20,
                          20
                      ],
                "r":  [
                          133,
                          91,
                          20,
                          20
                      ]
            },
    "burger":  {
                   "w":  224,
                   "h":  240,
                   "face":  "#f4a558",
                   "l":  [
                             69,
                             69,
                             24,
                             28
                         ],
                   "r":  [
                             131,
                             69,
                             24,
                             28
                         ]
               },
    "cactus":  {
                   "w":  224,
                   "h":  240,
                   "face":  "#80ab52",
                   "l":  [
                             73,
                             81,
                             21,
                             21
                         ],
                   "r":  [
                             130,
                             81,
                             21,
                             21
                         ]
               },
    "calico_cat": { "w": 224, "h": 240, "face": "#f5a552", "lSplit": "#fef4e4", "rFace": "#35343c", "rLine": "#fef4e4", "l": [63, 72, 24, 26], "r": [121, 71, 29, 28] },
    "carrot":  {
                   "w":  224,
                   "h":  240,
                   "face":  "#fe8a27",
                   "l":  [
                             79,
                             119,
                             17,
                             19
                         ],
                   "r":  [
                             127,
                             119,
                             17,
                             19
                         ]
               },
    "chick":  {
                  "w":  224,
                  "h":  240,
                  "face":  "#fce460",
                  "l":  [
                            68,
                            84,
                            25,
                            25
                        ],
                  "r":  [
                            130,
                            84,
                            25,
                            25
                        ]
              },
    "cow":  {
                "w":  224,
                "h":  240,
                "face":  "#ffffff",
                "l":  [
                          66,
                          75,
                          21,
                          20
                      ],
                "r":  [
                          137,
                          75,
                          21,
                          20
                      ]
            },
    "cupcake":  {
                    "w":  224,
                    "h":  240,
                    "face":  "#a96241",
                    "l":  [
                              77,
                              148,
                              22,
                              18
                          ],
                    "r":  [
                              124,
                              148,
                              22,
                              18
                          ]
                },
    "dino_egg":  {
                     "w":  224,
                     "h":  240,
                     "face":  "#fbf6e3",
                     "l":  [
                               61,
                               70,
                               31,
                               40
                           ],
                     "r":  [
                               123,
                               70,
                               31,
                               40
                           ]
                 },
    "flame":  {
                  "w":  224,
                  "h":  240,
                  "face":  "#fcc64a",
                  "l":  [
                            73,
                            136,
                            20,
                            20
                        ],
                  "r":  [
                            132,
                            136,
                            19,
                            20
                        ]
              },
    "frog":  {
                 "w":  224,
                 "h":  240,
                 "face":  "#91c860",
                 "l":  [
                           52,
                           52,
                           28,
                           20
                       ],
                 "r":  [
                           144,
                           52,
                           28,
                           20
                       ]
             },
    "ghost":  {
                  "w":  224,
                  "h":  240,
                  "face":  "#f7fcff",
                  "l":  [
                            58,
                            61,
                            31,
                            41
                        ],
                  "r":  [
                            128,
                            61,
                            31,
                            41
                        ]
              },
    "hamster":  {
                    "w":  224,
                    "h":  240,
                    "face":  "#f4be6a",
                    "l":  [
                              69,
                              61,
                              26,
                              28
                          ],
                    "r":  [
                              130,
                              61,
                              26,
                              28
                          ]
                },
    "koala":  {
                  "w":  224,
                  "h":  240,
                  "face":  "#a49da4",
                  "l":  [
                            69,
                            85,
                            16,
                            22
                        ],
                  "r":  [
                            136,
                            85,
                            16,
                            22
                        ]
              },
    "lamb":  {
                 "w":  224,
                 "h":  240,
                 "face":  "#fdebd9",
                 "l":  [
                           78,
                           78,
                           19,
                           21
                       ],
                 "r":  [
                           126,
                           78,
                           19,
                           21
                       ]
             },
    "octopus":  {
                    "w":  224,
                    "h":  240,
                    "face":  "#78d8f8",
                    "l":  [
                              59,
                              83,
                              30,
                              35
                          ],
                    "r":  [
                              135,
                              83,
                              30,
                              35
                          ]
                },
    "owl":  {
                "w":  224,
                "h":  240,
                "face":  "#f9e5c0",
                "l":  [
                          65,
                          67,
                          27,
                          23
                      ],
                "r":  [
                          128,
                          67,
                          27,
                          27
                      ]
            },
    "panda":  {
                  "w":  224,
                  "h":  240,
                  "face":  "#35343c",
                  "lLine":  "#f2f2f6",
                  "rLine":  "#f2f2f6",
                  "l":  [
                            70,
                            67,
                            21,
                            20
                        ],
                  "r":  [
                            133,
                            67,
                            21,
                            20
                        ]
              },
    "shiba":  {
                  "w":  224,
                  "h":  240,
                  "face":  "#faa447",
                  "l":  [
                            84,
                            74,
                            22,
                            25
                        ],
                  "r":  [
                            146,
                            74,
                            22,
                            24
                        ]
              },
    "sprout":  {
                   "w":  224,
                   "h":  240,
                   "face":  "#c56742",
                   "l":  [
                             72,
                             143,
                             25,
                             22
                         ],
                   "r":  [
                             125,
                             143,
                             25,
                             22
                         ]
               },
    "strawberry":  {
                       "w":  224,
                       "h":  240,
                       "face":  "#f1544b",
                       "l":  [
                                 76,
                                 113,
                                 18,
                                 21
                             ],
                       "r":  [
                                 130,
                                 113,
                                 18,
                                 21
                             ]
                   }
};

  function createBlinkSvg(avatarId) {
    const info = EYE_MAP[avatarId];
    if (!info) return null;

    const ns = 'http://www.w3.org/2000/svg';
    const svg = document.createElementNS(ns, 'svg');
    svg.setAttribute('viewBox', `0 0 ${info.w} ${info.h}`);
    svg.setAttribute('shape-rendering', 'crispEdges');
    svg.setAttribute('aria-hidden', 'true');
    svg.classList.add('blink-overlay');
    if (info.h === 240) {
      svg.classList.add('blink-buddy-240');
    }

    const sides = [
      { box: info.l, face: info.face, split: info.lSplit || null, line: info.lLine || '#2d1914' },
      { box: info.r, face: info.rFace || info.face, split: null, line: info.rLine || '#2d1914' },
    ];

    sides.forEach((s) => {
      const [x, y, w, h] = s.box;
      if (s.split) {
        const leftW = Math.ceil((w + 2) * 0.54);
        const bgL = document.createElementNS(ns, 'rect');
        bgL.setAttribute('x', String(x - 1));
        bgL.setAttribute('y', String(y - 1));
        bgL.setAttribute('width', String(leftW));
        bgL.setAttribute('height', String(h + 2));
        bgL.setAttribute('fill', s.face);

        const bgR = document.createElementNS(ns, 'rect');
        bgR.setAttribute('x', String(x - 1 + leftW));
        bgR.setAttribute('y', String(y - 1));
        bgR.setAttribute('width', String(w + 2 - leftW));
        bgR.setAttribute('height', String(h + 2));
        bgR.setAttribute('fill', s.split);

        svg.appendChild(bgL);
        svg.appendChild(bgR);
      } else {
        const bg = document.createElementNS(ns, 'rect');
        bg.setAttribute('x', String(x - 1));
        bg.setAttribute('y', String(y - 1));
        bg.setAttribute('width', String(w + 2));
        bg.setAttribute('height', String(h + 2));
        bg.setAttribute('fill', s.face);
        svg.appendChild(bg);
      }

      const lid = document.createElementNS(ns, 'rect');
      lid.setAttribute('x', String(x + 2));
      lid.setAttribute('y', String(y + Math.round(h * 0.56)));
      lid.setAttribute('width', String(Math.max(4, w - 4)));
      lid.setAttribute('height', '4');
      lid.setAttribute('fill', s.line);

      svg.appendChild(lid);
    });

    return svg;
  }

  function startBlinkLoop(getOverlayEl) {
    let timerId = null;
    let closeTimerId = null;
    let stopped = false;

    function setOpen(el, open) {
      if (!el) return;
      el.classList.toggle('is-blinking', !open);
      el.style.visibility = open ? 'hidden' : 'visible';
    }

    function triggerBlink(isDouble) {
      if (stopped) return;
      setOpen(getOverlayEl(), false);
      closeTimerId = setTimeout(() => {
        setOpen(getOverlayEl(), true);
        if (isDouble && !stopped) {
          closeTimerId = setTimeout(() => {
            setOpen(getOverlayEl(), false);
            closeTimerId = setTimeout(() => {
              setOpen(getOverlayEl(), true);
            }, 130);
          }, 95);
        }
      }, 145);
    }

    function scheduleNext() {
      if (stopped) return;
      const delay = 2600 + Math.floor(Math.random() * 2800);
      timerId = setTimeout(() => {
        const doubleBlink = Math.random() < 0.24;
        triggerBlink(doubleBlink);
        scheduleNext();
      }, delay);
    }

    scheduleNext();

    return {
      blinkNow: () => triggerBlink(false),
      stop: () => {
        stopped = true;
        if (timerId) clearTimeout(timerId);
        if (closeTimerId) clearTimeout(closeTimerId);
      },
    };
  }

  window.ChippuBlink = Object.freeze({
    createBlinkSvg,
    startBlinkLoop,
  });
})();
