using FluentValidation;
using QuestClass.Core.Entities;
using QuestClass.Core.Features.Courses.Shared;

namespace QuestClass.Core.Features.Courses.UpdateAnnouncement
{
    /// <summary>Only the fields sent change.</summary>
    /// <param name="Title">1–160 characters after trimming.</param>
    /// <param name="Body">1–5000 characters after trimming.</param>
    public sealed record UpdateAnnouncementRequest(string? Title, string? Body);
}
