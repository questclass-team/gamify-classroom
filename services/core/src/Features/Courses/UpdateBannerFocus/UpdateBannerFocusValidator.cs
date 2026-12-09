using FluentValidation;
using QuestClass.Core.Features.Courses.Shared;

namespace QuestClass.Core.Features.Courses.UpdateBannerFocus
{
    public sealed class UpdateBannerFocusValidator : AbstractValidator<UpdateBannerFocusRequest>
    {
        public UpdateBannerFocusValidator()
        {
            RuleFor(request => request.FocusX)
                .Must(value => value is not null && CourseUploads.IsFocus(value.Value))
                .WithMessage("The focus must be a number from 0 to 1.");

            RuleFor(request => request.FocusY)
                .Must(value => value is not null && CourseUploads.IsFocus(value.Value))
                .WithMessage("The focus must be a number from 0 to 1.");
        }
    }
}
