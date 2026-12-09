namespace QuestClass.Core.Features.Courses.UpdateBannerFocus
{
    /// <summary>The point of the banner kept in every crop.</summary>
    /// <param name="FocusX">0–1 from the left.</param>
    /// <param name="FocusY">0–1 from the top.</param>
    public sealed record UpdateBannerFocusRequest(double? FocusX, double? FocusY);
}
