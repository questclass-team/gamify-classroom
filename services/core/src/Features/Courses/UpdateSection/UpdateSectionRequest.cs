using FluentValidation;
using QuestClass.Core.Entities;
using QuestClass.Core.Features.Courses.Shared;

namespace QuestClass.Core.Features.Courses.UpdateSection
{
    /// <summary>Only the fields sent change.</summary>
    /// <param name="Title">1–120 characters after trimming.</param>
    /// <param name="Summary">At most 1000 characters; "" clears it.</param>
    public sealed record UpdateSectionRequest(string? Title, string? Summary);
}
