using QuestClass.Core.Entities;
using QuestClass.Core.Features.Courses.Shared;
using QuestClass.Core.Repositories;

namespace QuestClass.Core.Features.Groups.Shared
{
    /// <summary>Mappings used by more than one Groups slice.</summary>
    public static class GroupMappings
    {
        /// <param name="group">The group.</param>
        /// <param name="studentCount">Number of students in it.</param>
        /// <param name="course">Its course row, if any (for the banner).</param>
        public static GroupSummaryResponse ToGroupSummaryResponse(this Group group, int studentCount, Course? course = null)
        {
            return new GroupSummaryResponse(
                group.Id,
                group.Name,
                studentCount,
                group.CreatedAt,
                group.ArchivedAt,
                course.ToBannerResponse());
        }

        public static GroupDetailResponse ToGroupDetailResponse(this Group group, IReadOnlyList<GroupStudent> students)
        {
            return new GroupDetailResponse(
                group.Id,
                group.Name,
                group.CreatedAt,
                group.ArchivedAt,
                students.Select(student => student.ToGroupStudentResponse()).ToList());
        }

        public static GroupStudentResponse ToGroupStudentResponse(this GroupStudent groupStudent)
        {
            return new GroupStudentResponse(
                groupStudent.Student.Id,
                groupStudent.Student.Login,
                groupStudent.Student.DisplayName,
                groupStudent.AddedAt);
        }
    }
}
