// pi-web-access 的 Exa 类型引用了可选的网页转换和 PDF 模块，桌面包不加载这两个实现。
declare module "turndown" {
  export default class TurndownService {
    constructor(options: { headingStyle: string; codeBlockStyle: string });
    turndown(html: string): string;
  }
}

declare module "promise.try" {
  const promiseTry: { shim(): void };
  export default promiseTry;
}
