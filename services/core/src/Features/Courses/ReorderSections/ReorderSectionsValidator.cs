using FluentValidation;
using QuestClass.Core.Entities;
using QuestClass.Core.Features.Courses.Shared;

namespace QuestClass.Core.Features.Courses.ReorderSections
{
    public sealed class ReorderSectionsValidator : AbstractValidator<ReorderSectionsRequest>
    {
        public ReorderSectionsValidator()
        {
            RuleFor(request => request.SectionIds)
                .NotNull()
                .WithMessage(SectionMessages.SendEveryId);
        }
    }
}
