namespace QuestClass.Core.Common.Results
{
    /// <param name="Code">Stable machine-readable code, the problem's title.</param>
    /// <param name="Message">Human-readable reason, the problem's detail.</param>
    /// <param name="Type">Decides the HTTP status.</param>
    /// <param name="Field">
    /// For a validation error found by a handler: the request field it belongs to. The response is then a validation
    /// problem with <c>errors.{Field}</c>, the same shape the validators produce.
    /// </param>
    public sealed record Error(string Code, string Message, ErrorType Type, string? Field = null)
    {
        public static readonly Error None = new(string.Empty, string.Empty, ErrorType.None);

        public static Error Validation(string code, string message) =>
            new(code, message, ErrorType.Validation);

        /// <summary>A rule a validator cannot check alone (it needs stored data), reported under the field.</summary>
        public static Error InvalidField(string field, string message) =>
            new("Validation.Failed", message, ErrorType.Validation, field);

        public static Error Unauthorized(string code, string message) =>
            new(code, message, ErrorType.Unauthorized);

        public static Error Forbidden(string code, string message) =>
            new(code, message, ErrorType.Forbidden);

        public static Error NotFound(string code, string message) =>
            new(code, message, ErrorType.NotFound);

        public static Error Conflict(string code, string message) =>
            new(code, message, ErrorType.Conflict);

        public static Error TooLarge(string code, string message) =>
            new(code, message, ErrorType.TooLarge);
    }
}
