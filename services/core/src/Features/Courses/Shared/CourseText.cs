using FluentValidation;

namespace QuestClass.Core.Features.Courses.Shared
{
    /// <summary>Text rules shared by the course validators. Text is stored trimmed, so limits apply after trimming.</summary>
    public static class CourseText
    {
        /// <summary>Not empty after trimming and at most <paramref name="maxLength"/> characters.</summary>
        public static IRuleBuilderOptions<T, string?> RequiredText<T>(
            this IRuleBuilder<T, string?> ruleBuilder,
            int maxLength,
            string what)
        {
            return ruleBuilder
                .Must(value => !string.IsNullOrWhiteSpace(value))
                .WithMessage($"{what} is required.")
                .Must(value => value is null || value.Trim().Length <= maxLength)
                .WithMessage($"{what} must not exceed {maxLength} characters.");
        }

        /// <summary>Null or at most <paramref name="maxLength"/> characters.</summary>
        public static IRuleBuilderOptions<T, string?> OptionalText<T>(
            this IRuleBuilder<T, string?> ruleBuilder,
            int maxLength,
            string what)
        {
            return ruleBuilder
                .Must(value => value is null || value.Trim().Length <= maxLength)
                .WithMessage($"{what} must not exceed {maxLength} characters.");
        }

        /// <summary>An absolute http:// or https:// address.</summary>
        public static bool IsHttpUrl(string value)
        {
            return Uri.TryCreate(value.Trim(), UriKind.Absolute, out var uri) &&
                (uri.Scheme == Uri.UriSchemeHttp || uri.Scheme == Uri.UriSchemeHttps);
        }

        /// <summary>Trimmed text, "" for null.</summary>
        public static string Clean(string? value)
        {
            return value?.Trim() ?? string.Empty;
        }
    }
}
