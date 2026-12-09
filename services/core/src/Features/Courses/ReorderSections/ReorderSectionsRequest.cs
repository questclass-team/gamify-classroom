using FluentValidation;
using QuestClass.Core.Entities;
using QuestClass.Core.Features.Courses.Shared;

namespace QuestClass.Core.Features.Courses.ReorderSections
{
    /// <param name="SectionIds">Every section id of the course exactly once, in the new order.</param>
    public sealed record ReorderSectionsRequest(IReadOnlyList<Guid>? SectionIds);
}
