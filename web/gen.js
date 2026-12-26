/* Бесконечные вопросы «что выведет код»: числа случайны, верный ответ считает интерпретатор. */
(function (g) {
'use strict';
const rnd = (a, b) => a + Math.floor(Math.random() * (b - a + 1));
const pick = a => a[rnd(0, a.length - 1)];
const WORDS = ['java', 'spring', 'docker', 'hibernate', 'kotlin', 'maven', 'postgres', 'backend'];
/* каждый шаблон: {code, wrong: похожие на правду ответы, e: разбор} */
const T = [
  () => { const a = rnd(7, 30), b = rnd(3, 6); return { code: `int a = ${a}, b = ${b};\nSystem.out.println(a / b + " " + a % b);`, wrong: [`${(a / b).toFixed(1)} ${a % b}`, `${Math.round(a / b)} ${a % b}`, `${a % b} ${Math.floor(a / b)}`], e: 'Деление двух int отбрасывает дробную часть, % даёт остаток.' }; },
  () => { const x = rnd(1, 9); return { code: `int x = ${x};\nint y = x++ + ++x;\nSystem.out.println(x + " " + y);`, wrong: [`${x + 2} ${x * 2 + 1}`, `${x + 1} ${x * 2 + 1}`, `${x + 2} ${x * 2 + 3}`], e: 'x++ отдаёт старое значение и потом увеличивает, ++x сначала увеличивает.' }; },
  () => { const n = rnd(8, 15), s = rnd(2, 3); return { code: `int sum = 0;\nfor (int i = 1; i < ${n}; i += ${s}) {\n    sum += i;\n}\nSystem.out.println(sum);`, wrong: [], e: 'Выпишите значения i по шагам: условие строгое, граница не входит.' }; },
  () => { const w = pick(WORDS), a = rnd(1, 2), b = a + rnd(2, 3); return { code: `String s = "${w}";\ns.toUpperCase();\nSystem.out.println(s.substring(${a}, ${b}) + s.length());`, wrong: [w.slice(a, b).toUpperCase() + w.length, w.slice(a, b + 1) + w.length, w.slice(a - 1, b) + w.length], e: 'String неизменяем: результат toUpperCase() потерян. substring не включает правую границу.' }; },
  () => { const a = rnd(1, 9), b = rnd(1, 9); return { code: `int[] first = {${a}, ${b}};\nint[] second = first;\nsecond[0] += ${b};\nSystem.out.println(first[0] + " " + second[0]);`, wrong: [`${a} ${a + b}`, `${a} ${a}`, `${a + b} ${a}`], e: 'Массив это объект: обе переменные ссылаются на один и тот же.' }; },
  () => { const v = rnd(2, 20); return { code: `static void change(int n, int[] arr) {\n    n = n * 2;\n    arr[0] = arr[0] * 2;\n}\n\nint n = ${v};\nint[] arr = {${v}};\nchange(n, arr);\nSystem.out.println(n + " " + arr[0]);`, wrong: [`${v * 2} ${v * 2}`, `${v} ${v}`, `${v * 2} ${v}`], e: 'Java передаёт копии значений. Копия ссылки указывает на тот же массив.' }; },
  () => { const k = rnd(1, 3); return { code: `int day = ${k}, r = 0;\nswitch (day) {\n    case 1: r += 1;\n    case 2: r += 10;\n    case 3: r += 100; break;\n    default: r = -1;\n}\nSystem.out.println(r);`, wrong: ['1', '10', '100', '111', '110', '-1'], e: 'Без break выполнение проваливается в следующий case.' }; },
  () => { const a = rnd(1, 8), b = rnd(1, 8); return { code: `System.out.println(${a} + ${b} + "|" + ${a} + ${b});`, wrong: [`${a + b}|${a + b}`, `${a}${b}|${a}${b}`, `${a}${b}|${a + b}`], e: 'Слева направо: сначала числа складываются, после первой строки всё склеивается.' }; },
  () => { const d = rnd(1, 90); return { code: `int big = Integer.MAX_VALUE - ${d};\nbig += ${d + rnd(1, 3)};\nSystem.out.println(big < 0);\nSystem.out.println(big - Integer.MIN_VALUE);`, wrong: ['false\n0', 'false\n1', 'true\n-1'], e: 'int переполняется молча и переходит к Integer.MIN_VALUE.' }; },
  () => { const a = rnd(3, 6), v = a - 2; return { code: `List<Integer> list = new ArrayList<>(List.of(${v}, ${a}, ${a + 3}, ${a + 5}, ${a + 7}, ${a + 9}));\nlist.remove(${v});\nlist.remove(Integer.valueOf(${a}));\nSystem.out.println(list);`, wrong: [`[${a + 3}, ${a + 5}, ${a + 7}, ${a + 9}]`, `[${v}, ${a + 3}, ${a + 5}, ${a + 7}, ${a + 9}]`, `[${a}, ${a + 3}, ${a + 5}, ${a + 7}, ${a + 9}]`], e: 'remove(int) удаляет по индексу, remove(Object) по значению.' }; },
  () => { const w = pick(['banana', 'success', 'committee', 'assessment', 'coffee']); return { code: `var map = new TreeMap<Character, Integer>();\nfor (char c : "${w}".toCharArray()) {\n    map.merge(c, 1, Integer::sum);\n}\nSystem.out.println(map.firstKey() + "=" + map.firstEntry().getValue() + " " + map.size());`, wrong: [`${w[0]}=1 ${new Set(w).size}`, `${[...w].sort()[0]}=1 ${w.length}`, `${w[0]}=1 ${w.length}`, `${[...w].sort()[0]}=1 ${new Set(w).size}`], e: 'TreeMap хранит ключи по возрастанию, merge считает повторы.' }; },
  () => { const n = rnd(4, 9), m = rnd(2, 4); return { code: `int r = IntStream.rangeClosed(1, ${n})\n    .filter(i -> i % 2 != 0)\n    .map(i -> i * ${m})\n    .sum();\nSystem.out.println(r);`, wrong: [], e: 'Сначала фильтр оставляет нечётные, потом каждое умножается, затем суммируются.' }; },
  () => { const n = rnd(3, 6); return { code: `static int f(int n) {\n    if (n <= 1) return 1;\n    return n + f(n - 2);\n}\n\nSystem.out.println(f(${n}) + " " + f(${n + 1}));`, wrong: [], e: 'Разверните вызовы: аргумент уменьшается на 2, пока не станет ≤ 1.' }; },
  () => { const a = rnd(2, 9); return { code: `static int test() {\n    int x = ${a};\n    try {\n        return x;\n    } finally {\n        x = x * 10;\n        System.out.print("f ");\n    }\n}\n\nSystem.out.println(test());`, wrong: [`f ${a * 10}`, `${a}`, `${a} f`], e: 'Значение для return вычислено до finally, но finally всё равно выполняется.' }; },
  () => { const a = rnd(2, 5), b = rnd(6, 9); return { code: `class Base {\n    int value() { return ${a}; }\n    void show() { System.out.print(value()); }\n}\nclass Child extends Base {\n    @Override\n    int value() { return ${b}; }\n}\n\nBase x = new Child();\nx.show();\nSystem.out.println(" " + (x instanceof Base));`, wrong: [`${a} true`, `${b} false`, `${a} false`], e: 'Метод выбирается по реальному типу объекта, даже если вызов идёт из родителя.' }; },
  () => { const c = pick('abcdmnpq'.split('')), k = rnd(1, 3); return { code: `char c = '${c}';\nSystem.out.println(c + ${k});\nc += ${k};\nSystem.out.println(c);`, wrong: [`${String.fromCharCode(c.charCodeAt(0) + k)}\n${String.fromCharCode(c.charCodeAt(0) + k)}`, `${c}${k}\n${String.fromCharCode(c.charCodeAt(0) + k)}`, `${c.charCodeAt(0) + k}\n${c.charCodeAt(0) + k}`], e: 'char + int даёт int, а += приводит результат обратно к char.' }; },
  () => { const a = rnd(2, 6), b = rnd(3, 6); return { code: `int count = 0;\nfor (int i = 0; i < ${a}; i++) {\n    for (int j = 0; j < ${b}; j++) {\n        if (j > i) break;\n        count++;\n    }\n}\nSystem.out.println(count);`, wrong: [String(a * b)], e: 'break прерывает только внутренний цикл.' }; },
  () => { const w = pick(WORDS), x = pick(WORDS); return { code: `StringBuilder sb = new StringBuilder("${w.slice(0, 3)}");\nsb.append("${x.slice(0, 2)}").reverse().insert(1, '-');\nSystem.out.println(sb);`, wrong: [w.slice(0, 3)[0] + '-' + w.slice(1, 3) + x.slice(0, 2), x.slice(0, 2) + '-' + w.slice(0, 3), [...(w.slice(0, 3) + x.slice(0, 2))].reverse().join('') + '-'], e: 'Методы StringBuilder меняют один и тот же объект по очереди.' }; }
];
function make(tpl) {
  const t = tpl(), r = g.MiniJava.run(t.code);
  if (r.error) return null;
  const right = r.out.replace(/\n$/, '');
  const set = [];
  const add = w => { w = String(w); if (w !== right && !set.includes(w)) set.push(w); };
  g.shuffle(t.wrong).forEach(add);
  const nums = right.match(/\d+/g);
  for (let d = 1; set.length < 3 && d < 12; d++) {
    if (nums) add(right.replace(/\d+(?!.*\d)/s, n => String(Math.max(0, +n + (d % 2 ? (d + 1) / 2 : -d / 2)))));
    else add(right === 'true' ? 'false' : right + d);
  }
  return { t: 'out', q: 'Что выведет код?', code: t.code, o: [right, ...set.slice(0, 3)], e: t.e };
}
g.GEN_TEMPLATES = T;
g.generate = function (n) {
  const out = []; let order = [];
  while (out.length < n) { if (!order.length) order = g.shuffle(T); const q = make(order.pop()); if (q) out.push(q); }
  return out;
};
if (!g.shuffle) g.shuffle = a => { a = a.slice(); for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };
})(typeof window !== 'undefined' ? window : globalThis);
