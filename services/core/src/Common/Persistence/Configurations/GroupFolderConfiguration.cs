using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Metadata.Builders;
using QuestClass.Core.Entities;

namespace QuestClass.Core.Common.Persistence.Configurations
{
    public sealed class GroupFolderConfiguration : IEntityTypeConfiguration<GroupFolder>
    {
        public void Configure(EntityTypeBuilder<GroupFolder> builder)
        {
            builder.ToTable(
                "group_folders",
                tableBuilder => tableBuilder.HasCheckConstraint("ck_group_folders_name_not_blank", "btrim(name) <> ''"));

            builder.HasKey(folder => folder.Id);

            builder.Property(folder => folder.Id)
                .ValueGeneratedNever();

            builder.Property(folder => folder.Name)
                .HasMaxLength(GroupFolder.NameMaxLength)
                .IsRequired();

            builder.Property(folder => folder.Color)
                .HasMaxLength(GroupFolder.ColorMaxLength)
                .IsRequired();

            // Restrict: users are soft-deleted, their rows stay.
            builder.HasOne<User>()
                .WithMany()
                .HasForeignKey(folder => folder.OwnerId)
                .OnDelete(DeleteBehavior.Restrict);

            builder.HasIndex(folder => new { folder.OwnerId, folder.CreatedAt });
        }
    }

    public sealed class FolderGroupConfiguration : IEntityTypeConfiguration<FolderGroup>
    {
        public void Configure(EntityTypeBuilder<FolderGroup> builder)
        {
            builder.ToTable("folder_groups");

            // One folder per group and user.
            builder.HasKey(item => new { item.OwnerId, item.GroupId });

            // Deleting a folder puts its groups back outside every folder.
            builder.HasOne<GroupFolder>()
                .WithMany()
                .HasForeignKey(item => item.FolderId)
                .OnDelete(DeleteBehavior.Cascade);

            builder.HasOne<User>()
                .WithMany()
                .HasForeignKey(item => item.OwnerId)
                .OnDelete(DeleteBehavior.Restrict);

            builder.HasOne<Group>()
                .WithMany()
                .HasForeignKey(item => item.GroupId)
                .OnDelete(DeleteBehavior.Restrict);
        }
    }
}
