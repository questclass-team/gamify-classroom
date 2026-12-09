using FluentValidation;
using QuestClass.Core.Entities;
using QuestClass.Core.Features.Courses.Shared;

namespace QuestClass.Core.Features.Courses.UpdateAnnouncement
{
    public sealed class UpdateAnnouncementValidator : AbstractValidator<UpdateAnnouncementRequest>
    {
        public UpdateAnnouncementValidator()
        {
            RuleFor(request => request.Title)
                .RequiredText(CourseAnnouncement.TitleMaxLength, "The title")
                .When(request => request.Title is not null);
            RuleFor(request => request.Body)
                .RequiredText(CourseAnnouncement.BodyMaxLength, "The text")
                .When(request => request.Body is not null);
        }
    }
}
