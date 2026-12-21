using QuestClass.Core.Features.Groups.AddStudent;
using QuestClass.Core.Features.Groups.AdminLookup;
using QuestClass.Core.Features.Groups.Archive;
using QuestClass.Core.Features.Groups.Create;
using QuestClass.Core.Features.Groups.GetById;
using QuestClass.Core.Features.Groups.List;
using QuestClass.Core.Features.Groups.ListMine;
using QuestClass.Core.Features.Groups.RemoveStudent;
using QuestClass.Core.Features.Groups.Rename;
using QuestClass.Core.Features.Groups.Roster;

namespace QuestClass.Core.Features.Groups
{
    public static class GroupsServiceCollectionExtensions
    {
        /// <summary>
        /// Teachers' class groups and their students, renaming and archiving them; students' own groups and group
        /// rosters.
        /// </summary>
        public static IServiceCollection AddGroupsFeature(this IServiceCollection services)
        {
            services.AddScoped<CreateGroupHandler>();
            services.AddScoped<LookupAdminGroupsHandler>();
            services.AddScoped<ListGroupsHandler>();
            services.AddScoped<GetGroupHandler>();
            services.AddScoped<RenameGroupHandler>();
            services.AddScoped<ArchiveGroupHandler>();
            services.AddScoped<AddGroupStudentHandler>();
            services.AddScoped<RemoveGroupStudentHandler>();
            services.AddScoped<ListMyGroupsHandler>();
            services.AddScoped<GetGroupRosterHandler>();

            return services;
        }
    }
}
