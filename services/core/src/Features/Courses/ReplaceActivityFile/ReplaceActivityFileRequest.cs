namespace QuestClass.Core.Features.Courses.ReplaceActivityFile
{
    /// <summary>multipart/form-data with the new file in the field <c>file</c>.</summary>
    public sealed class ReplaceActivityFileRequest
    {
        /// <summary>PDF, document, sheet, presentation, text, ZIP or image, at most 20 MB.</summary>
        public IFormFile? File { get; init; }
    }
}
