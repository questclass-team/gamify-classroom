using System.Globalization;
using QuestClass.Core.Common.Results;
using QuestClass.Core.Common.Storage;
using QuestClass.Core.Entities;

namespace QuestClass.Core.Features.Courses.Shared
{
    /// <summary>A checked upload: what to store it as.</summary>
    /// <param name="Extension">Lower-case extension the file is stored with.</param>
    /// <param name="ContentType">The type it is served as, chosen by the server.</param>
    public sealed record CheckedUpload(string Extension, string ContentType);

    /// <summary>
    /// Checks of uploaded files. The type is decided by the extension and the file's first bytes, never by the type the
    /// browser sends. Problems are reported under the form field (<c>errors.File</c>, <c>errors.FocusX</c>).
    /// </summary>
    public static class CourseUploads
    {
        public const string FileField = "File";

        /// <summary>A material of a file activity: an allowed type, 1 byte to 20 MB, a name of at most 255 characters.</summary>
        public static async Task<Result<CheckedUpload>> CheckActivityFileAsync(
            IFormFile? file,
            CancellationToken cancellationToken = default)
        {
            if (file is null)
            {
                return Invalid("Send the file in the form field 'file'.");
            }

            var name = FileName(file);
            var extension = FileTypes.ExtensionOf(name);

            if (!FileTypes.ActivityExtensions.TryGetValue(extension, out var contentType))
            {
                return Invalid("This type of file is not accepted. Send a PDF, document, sheet, presentation, text, ZIP or image.");
            }

            if (file.Length == 0)
            {
                return Invalid("The file is empty.");
            }

            if (file.Length > CourseActivity.FileMaxBytes)
            {
                return Invalid($"The file must not exceed {CourseActivity.FileMaxBytes / 1024 / 1024} MB.");
            }

            if (name.Length > CourseActivity.FileNameMaxLength)
            {
                return Invalid($"The file name must not exceed {CourseActivity.FileNameMaxLength} characters.");
            }

            await using var content = file.OpenReadStream();
            var header = await FileTypes.ReadHeaderAsync(content, cancellationToken);

            return FileTypes.ContentMatches(extension, header)
                ? Result<CheckedUpload>.Success(new CheckedUpload(extension, contentType))
                : Invalid($"The content of the file is not a .{extension} file.");
        }

        /// <summary>A banner: a PNG, JPEG or WebP image (by its content) of at most 2 MB.</summary>
        public static async Task<Result<CheckedUpload>> CheckBannerAsync(
            IFormFile? file,
            CancellationToken cancellationToken = default)
        {
            var message = $"The banner must be a PNG, JPEG or WebP image of at most {Course.BannerMaxBytes / 1024 / 1024} MB.";

            if (file is null || file.Length == 0 || file.Length > Course.BannerMaxBytes)
            {
                return Invalid(message);
            }

            await using var content = file.OpenReadStream();
            var extension = FileTypes.DetectBannerImage(await FileTypes.ReadHeaderAsync(content, cancellationToken));

            return extension is null
                ? Invalid(message)
                : Result<CheckedUpload>.Success(new CheckedUpload(extension, FileTypes.ImageContentType(extension)));
        }

        /// <summary>The name shown and used for downloads: no folders, no control characters.</summary>
        public static string FileName(IFormFile file)
        {
            var name = Path.GetFileName(file.FileName.Replace('\\', '/'));

            return new string(name.Where(character => !char.IsControl(character)).ToArray()).Trim();
        }

        /// <summary>A focal point coordinate sent as form text ("0.25"); left out means the middle.</summary>
        public static bool TryReadFocus(string? value, out double focus)
        {
            if (value is null)
            {
                focus = 0.5;
                return true;
            }

            return double.TryParse(value, NumberStyles.Float, CultureInfo.InvariantCulture, out focus)
                && IsFocus(focus);
        }

        public static bool IsFocus(double value)
        {
            return value is >= 0 and <= 1;
        }

        private static Result<CheckedUpload> Invalid(string message)
        {
            return Result<CheckedUpload>.Failure(Error.InvalidField(FileField, message));
        }
    }
}
