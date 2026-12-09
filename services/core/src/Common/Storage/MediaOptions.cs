using Microsoft.Extensions.Options;

namespace QuestClass.Core.Common.Storage
{
    /// <summary>Where uploaded files live (<c>Media__Root</c>); in Docker the <c>core-media</c> volume.</summary>
    public sealed class MediaOptions
    {
        public const string SectionName = "Media";

        /// <summary>Directory of the stored files; a relative path is resolved against the working directory.</summary>
        public string Root { get; set; } = "media";
    }

    public sealed class MediaOptionsValidator : IValidateOptions<MediaOptions>
    {
        public ValidateOptionsResult Validate(string? name, MediaOptions options)
        {
            return string.IsNullOrWhiteSpace(options.Root)
                ? ValidateOptionsResult.Fail("Media:Root must name the directory of uploaded files.")
                : ValidateOptionsResult.Success;
        }
    }
}
