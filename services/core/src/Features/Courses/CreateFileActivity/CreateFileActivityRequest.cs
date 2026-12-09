namespace QuestClass.Core.Features.Courses.CreateFileActivity
{
    /// <summary>A new file activity as multipart/form-data.</summary>
    public sealed class CreateFileActivityRequest
    {
        /// <summary>Must be "file".</summary>
        public string? Kind { get; init; }

        /// <summary>PDF, document, sheet, presentation, text, ZIP or image, at most 20 MB.</summary>
        public IFormFile? File { get; init; }

        /// <summary>1–160 characters after trimming.</summary>
        public string? Title { get; init; }

        /// <summary>At most 1000 characters; optional.</summary>
        public string? Summary { get; init; }

        /// <summary>Hidden from students; false when left out.</summary>
        public bool? Hidden { get; init; }
    }
}
