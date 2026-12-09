namespace QuestClass.Core.Features.Courses.UploadBanner
{
    /// <summary>multipart/form-data: the image and the point kept in every crop.</summary>
    public sealed class UploadBannerRequest
    {
        /// <summary>PNG, JPEG or WebP (by its content), at most 2 MB.</summary>
        public IFormFile? File { get; init; }

        /// <summary>0–1 from the left, with a dot ("0.25"); 0.5 when left out.</summary>
        public string? FocusX { get; init; }

        /// <summary>0–1 from the top, with a dot; 0.5 when left out.</summary>
        public string? FocusY { get; init; }
    }
}
