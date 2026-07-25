/** The output of `ToolValidationService.validate` — arguments that have
 * been type-checked against the tool's declared parameter schema and
 * filtered down to ONLY the keys that tool actually declares (any extra/
 * hallucinated key the model produced is silently dropped, never passed
 * through — see ToolValidationService's class comment). Never includes
 * `undefined` values for omitted optional parameters. */
export type ValidatedToolArguments = Record<string, string | number | boolean>;
