using FluentValidation;
using QuestClass.Core.Entities;
using QuestClass.Core.Features.Courses.Shared;

namespace QuestClass.Core.Features.Courses.CreateAnnouncement
{
    public sealed class CreateAnnouncementValidator : AbstractValidator<CreateAnnouncementRequest>
    {
        public CreateAnnouncementValidator()
        {
            RuleFor(request => request.Title).RequiredText(CourseAnnouncement.TitleMaxLength, "The title");
            RuleFor(request => request.Body).RequiredText(CourseAnnouncement.BodyMaxLength, "The text");
        }
    }
}
