/* How the copy in `./en` takes values: named placeholders, and one/other forms for counted nouns. */

type PluralForms = { one: string; other: string };

/** `template` with each `{name}` replaced by `vars.name`. Throws on a placeholder with no value. */
export const fill = (template: string, vars: Record<string, string | number>) =>
    template.replace(/\{(\w+)\}/g, (_, name: string) => {
        if (!Object.hasOwn(vars, name)) throw new Error(`No value for {${name}} in "${template}"`);
        return String(vars[name]);
    });

/** The form for a count. It's filled by the caller, since a zero may be worded ("no"). */
export const plural = (count: number, forms: PluralForms) => (count === 1 ? forms.one : forms.other);
