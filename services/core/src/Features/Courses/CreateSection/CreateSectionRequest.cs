using FluentValidation;
using QuestClass.Core.Entities;
using QuestClass.Core.Features.Courses.Shared;

namespace QuestClass.Core.Features.Courses.CreateSection
{
    /// <param name="Title">1–120 characters after trimming.</param>
    /// <param name="Summary">At most 1000 characters; optional.</param>
    public sealed record CreateSectionRequest(string? Title, string? Summary);
}
