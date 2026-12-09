using FluentValidation;
using QuestClass.Core.Features.Courses.Shared;

namespace QuestClass.Core.Features.Courses.UploadBanner
{
    /// <remarks>The image itself is checked by the handler, which reads its first bytes.</remarks>
    public sealed class UploadBannerValidator : AbstractValidator<UploadBannerRequest>
    {
        public UploadBannerValidator()
        {
            RuleFor(request => request.FocusX)
                .Must(value => CourseUploads.TryReadFocus(value, out _))
                .WithMessage("The focus must be a number from 0 to 1.");

            RuleFor(request => request.FocusY)
                .Must(value => CourseUploads.TryReadFocus(value, out _))
                .WithMessage("The focus must be a number from 0 to 1.");
        }
    }
}
