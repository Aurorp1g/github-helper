/**
 * GitHub Helper - 词库类型声明
 * 作者：Aurorp1g
 */
declare const I18N: {
  conf: {
    rePagePath: RegExp;
    rePagePathRepo: RegExp;
    rePagePathOrg: RegExp;
    characterDataPage: string[];
    ignoreMutationSelectorPage: Record<string, string[]>;
    ignoreSelectorPage: Record<string, string[]>;
    rePageClass: RegExp;
    reIgnoreClass: RegExp;
    reIgnoreItemprop: RegExp;
    reIgnoreId: RegExp;
    reIgnoreTag: string[];
    reactGlobalNavLabels: Record<string, string>;
  };
  [locale: string]: Record<string, {
    static?: Record<string, string>;
    regexp?: Array<[string | RegExp, string]>;
    selector?: Array<[string, string]>;
    title?: {
      static?: Record<string, string>;
      regexp?: Array<[string | RegExp, string]>;
    };
  }>;
};

export default I18N;