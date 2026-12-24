/* people */
(function () {
  'use strict';
  const { shallowRef } = SL.reactivity;
  const { DEMO_AVATARS } = SL;
  const SURNAMES =
    '王李张刘陈杨黄赵吴周徐孙马朱胡郭何高林罗郑梁谢宋唐许韩冯邓曹彭曾肖田董袁潘于蒋蔡余杜叶程苏魏吕丁任沈姚卢姜崔钟谭陆汪范金石廖贾夏韦付方白邹孟熊秦邱江尹薛闫段雷侯龙史陶黎贺顾毛郝龚邵万钱严覃武戴莫孔向汤';
  const GIVEN =
    '伟芳娜敏静丽强磊军洋勇艳杰娟涛明超秀霞平刚桂英华玉萍红娥玲飞鹏辉宇晨浩然欣怡子轩梓涵思雨嘉琪俊熙雅婷佳豪宏志海波立新文斌丹凯云峰亮建国晓东莉颖慧晶倩琳婧瑶琪蕾薇睿博宁远航舟泽楠岚';
  const DEPTS = [
    '研发一部',
    '研发二部',
    '测试中心',
    '产品部',
    '市场部',
    '销售一部',
    '销售二部',
    '财务部',
    '人力资源部',
    '行政部',
    '供应链',
    '生产制造部',
    '质量部',
    '客户服务部',
    '法务部',
    '信息技术部',
  ];
  /** 固定种子的随机数 */
  const mulberry32 = (seed) => {
    let a = seed >>> 0;
    return () => {
      a = (a + 0x6d2b79f5) >>> 0;
      let t = a;
      t = Math.imul(t ^ (t >>> 15), t | 1);
      t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  };
  const createDemoPeople = (count, seed = 20271010) => {
    const rand = mulberry32(seed);
    const used = new Set();
    // 工号前缀分几段
    const prefixes = ['100', '102', '108', '115', '203', '210', '236', '301', '318', '402', '517'];
    const list = [];
    for (let i = 0; i < count; i++) {
      let empNo = '';
      do {
        const prefix = prefixes[Math.floor(rand() * prefixes.length)];
        empNo = prefix + String(Math.floor(rand() * 1000)).padStart(3, '0');
      } while (used.has(empNo));
      used.add(empNo);
      const surname = SURNAMES[Math.floor(rand() * SURNAMES.length)];
      const givenLength = rand() < 0.6 ? 2 : 1;
      let given = '';
      for (let g = 0; g < givenLength; g++) given += GIVEN[Math.floor(rand() * GIVEN.length)];
      list.push({
        key: `demo-${empNo}`,
        empNo,
        name: surname + given,
        dept: DEPTS[Math.floor(rand() * DEPTS.length)],
        seed: Math.floor(rand() * 2 ** 31),
        avatar: DEMO_AVATARS.length ? DEMO_AVATARS[i % DEMO_AVATARS.length] : undefined,
      });
    }
    return list;
  };
  /** 当前名单 */
  const people = shallowRef([]);
  /** 已中奖的工号 */
  const wonKeys = shallowRef(new Set());
  const resetWinners = () => {
    wonKeys.value = new Set();
  };
  const pickWinners = (count, allowRepeat) => {
    const pool = allowRepeat ? people.value : people.value.filter((p) => !wonKeys.value.has(p.key));
    const result = [];
    const taken = new Set();
    const n = Math.min(count, pool.length);
    while (result.length < n) {
      const index = Math.floor(Math.random() * pool.length);
      if (taken.has(index)) continue;
      taken.add(index);
      result.push(pool[index]);
    }
    if (!allowRepeat) {
      const next = new Set(wonKeys.value);
      for (const person of result) next.add(person.key);
      wonKeys.value = next;
    }
    return result;
  };
  // ---------- 导入 ----------
  const splitCsvLine = (line) => {
    const cells = [];
    let current = '';
    let quoted = false;
    for (let i = 0; i < line.length; i++) {
      const ch = line[i];
      if (quoted) {
        if (ch === '"' && line[i + 1] === '"') {
          current += '"';
          i++;
        } else if (ch === '"') quoted = false;
        else current += ch;
      } else if (ch === '"') quoted = true;
      else if (ch === ',' || ch === '\t') {
        cells.push(current.trim());
        current = '';
      } else current += ch;
    }
    cells.push(current.trim());
    return cells;
  };
  /**
   * 解析名单 CSV（工号,姓名,部门）。
   * 无表头时按前三列，工号补足六位。
   */
  const parsePeopleCsv = (text, stats = {}) => {
    stats.invalid = 0;
    stats.duplicates = 0;
    const lines = text
      .replace(/^﻿/, '')
      .split(/\r?\n/)
      .filter((line) => line.trim());
    if (!lines.length) return [];
    const header = splitCsvLine(lines[0]);
    const find = (words) =>
      header.findIndex((cell) => words.some((word) => cell.toLowerCase().includes(word)));
    let noCol = find(['工号', '编号', 'id', 'no']);
    let nameCol = find(['姓名', '名字', 'name']);
    let deptCol = find(['部门', '组', 'dept']);
    let start = 1;
    if (noCol < 0 && nameCol < 0) {
      noCol = 0;
      nameCol = 1;
      deptCol = 2;
      start = 0;
    }
    const list = [];
    const used = new Set();
    for (let i = start; i < lines.length; i++) {
      const cells = splitCsvLine(lines[i]);
      const raw = cells[noCol] || '';
      if (!/^\d{1,6}$/.test(raw)) {
        stats.invalid++;
        continue;
      }
      const empNo = raw.padStart(6, '0');
      if (used.has(empNo)) {
        stats.duplicates++;
        continue;
      }
      used.add(empNo);
      list.push({
        key: `emp-${empNo}`,
        empNo,
        name: cells[nameCol] || '',
        dept: deptCol >= 0 ? cells[deptCol] || '' : '',
        seed: Number(empNo) * 7919,
      });
    }
    return list;
  };
  /** 按文件名匹配照片，返回匹配数 */
  const attachPhotos = (list, files) => {
    const byNo = new Map(list.map((p) => [p.empNo, p]));
    const byName = new Map(list.map((p) => [p.name, p]));
    let matched = 0;
    for (const file of files) {
      if (!/\.(jpe?g|png|webp|bmp)$/i.test(file.name)) continue;
      const stem = file.name.replace(/\.[^.]+$/, '').trim();
      const digits = stem.replace(/\D/g, '');
      const person =
        (digits.length >= 6 ? byNo.get(digits.slice(-6)) : undefined) || byName.get(stem);
      if (person) {
        person.photo = file;
        matched++;
      }
    }
    return matched;
  };

  Object.assign(SL, {
    mulberry32,
    createDemoPeople,
    people,
    wonKeys,
    resetWinners,
    pickWinners,
    parsePeopleCsv,
    attachPhotos,
  });
})();
