/**
 * Regression (fixed in probe 044259b / 31ece27): 32-bit sign extension was written `v - (1 << 32)`, which is v - 1
 * in JS (shift counts are mod 32), so asr, mult and fix2dez were wrong for negative longs; strcat appended raw bytes
 * after the NUL instead of joining the NUL-terminated texts (C# OpStrcat). Same bytes as the C test in ediabasx-embedded test/test_vm.c.
 *   move L0,#-64.L ; asr L0,#$2.B ; move L1,#-3.L ; mult L1,#$4.L ; move L2,#-5.L ; fix2dez S0,L2 ;
 *   move S1,"abc" ; strcat S1,"def" ; eoj
 */
import { describe, expect, it } from "vitest";
import { Interpreter, signExtend } from "./interpreter";
import { RegisterSet } from "./registers";
import type { PrgFile } from "@emdzej/ediabasx-best-parser";

const code = new Uint8Array([
  0x00, 0x47, 0x18, 0xc0, 0xff, 0xff, 0xff, 0x18, 0x45, 0x18, 0x02, 0x00, 0x47, 0x19, 0xfd, 0xff, 0xff, 0xff,
  0x05, 0x47, 0x19, 0x04, 0x00, 0x00, 0x00, 0x00, 0x47, 0x1a, 0xfb, 0xff, 0xff, 0xff, 0x7a, 0x14, 0x1c, 0x1a,
  0x00, 0x18, 0x1d, 0x04, 0x00, 0x61, 0x62, 0x63, 0x00, 0x7e, 0x18, 0x1d, 0x04, 0x00, 0x64, 0x65, 0x66, 0x00,
  0x1d, 0x00,
]);

const prg = {
  header: { magic: "", version: 1, stringTableOffset: 0, stringTableEnd: 0, jobTableOffset: 0, jobTableEnd: 0, codeOffset: 0, codeEnd: 0, nameTableOffset: 0, nameTableEnd: 0, dataOffset: 0 },
  rawBuffer: code,
  metadata: {},
  rawContent: "",
  strings: [],
  jobs: [{ name: "TEST", offset: 0, argCount: 0, resultCount: 0, args: [], results: [] }],
  binaryJobs: [],
  tables: [],
  code,
} as PrgFile;

describe("signed 32-bit arithmetic and strcat", () => {
  it("matches the C# reference", async () => {
    const registers = new RegisterSet();
    await new Interpreter(prg).execute("TEST", { registers });
    expect(registers.getL(0) | 0).toBe(-16); // asr -64,2 (was -17)
    expect(registers.getL(1) | 0).toBe(-12); // mult -3,4
    expect(registers.getS(0)).toBe("-5");
    expect(registers.getS(1)).toBe("abcdef");
    expect([...registers.getSBinary(1)]).toEqual([0x61, 0x62, 0x63, 0x64, 0x65, 0x66, 0]);
  });

  it("signExtend handles every length", () => {
    expect(signExtend(0xff, 1)).toBe(-1);
    expect(signExtend(0x7f, 1)).toBe(127);
    expect(signExtend(0x8000, 2)).toBe(-32768);
    expect(signExtend(0xffffffc0, 4)).toBe(-64);
    expect(signExtend(0x7fffffff, 4)).toBe(0x7fffffff);
  });
});
