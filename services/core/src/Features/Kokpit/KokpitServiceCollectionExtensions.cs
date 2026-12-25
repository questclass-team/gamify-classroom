using QuestClass.Core.Features.Kokpit.CreateFolder;
using QuestClass.Core.Features.Kokpit.CreateNote;
using QuestClass.Core.Features.Kokpit.DeleteFolder;
using QuestClass.Core.Features.Kokpit.DeleteNote;
using QuestClass.Core.Features.Kokpit.GetAgenda;
using QuestClass.Core.Features.Kokpit.ListFolders;
using QuestClass.Core.Features.Kokpit.ListNotes;
using QuestClass.Core.Features.Kokpit.PutGroupInFolder;
using QuestClass.Core.Features.Kokpit.RemoveGroupFromFolder;
using QuestClass.Core.Features.Kokpit.Shared;
using QuestClass.Core.Features.Kokpit.UpdateFolder;
using QuestClass.Core.Features.Kokpit.UpdateNote;

namespace QuestClass.Core.Features.Kokpit
{
    public static class KokpitServiceCollectionExtensions
    {
        /// <summary>A user's own Kokpit (SCRUM-50): the agenda of their courses, their notes and folders of groups.</summary>
        public static IServiceCollection AddKokpitFeature(this IServiceCollection services)
        {
            services.AddScoped<NoteTargetCheck>();

            services.AddScoped<GetAgendaHandler>();
            services.AddScoped<ListNotesHandler>();
            services.AddScoped<CreateNoteHandler>();
            services.AddScoped<UpdateNoteHandler>();
            services.AddScoped<DeleteNoteHandler>();
            services.AddScoped<ListFoldersHandler>();
            services.AddScoped<CreateFolderHandler>();
            services.AddScoped<UpdateFolderHandler>();
            services.AddScoped<DeleteFolderHandler>();
            services.AddScoped<PutGroupInFolderHandler>();
            services.AddScoped<RemoveGroupFromFolderHandler>();

            return services;
        }
    }
}
