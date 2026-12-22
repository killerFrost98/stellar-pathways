import { Component, OnInit } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { CommonModule } from '@angular/common';
import { DomSanitizer, SafeHtml } from '@angular/platform-browser';
import { RouterLink } from '@angular/router';
import { BLOG_SECTIONS, BlogItem, BlogSection } from './posts';

@Component({
  selector: 'app-blog',
  standalone: true,
  imports: [CommonModule, RouterLink],
  templateUrl: './blog.component.html',
  styleUrls: ['./blog.component.css']
})
export class BlogComponent implements OnInit {
  blogSections = BLOG_SECTIONS;

  selectedContent: SafeHtml = '';
  selectedItem: BlogItem | null = null;
  isSidebarOpen: boolean = false; // Hidden by default

  constructor(private http: HttpClient, private sanitizer: DomSanitizer) { }

  ngOnInit(): void {
    // Optionally load the first post by default
    const firstSectionWithItems = this.blogSections.find(s => s.items.length > 0);
    if (firstSectionWithItems) {
      this.loadContent(firstSectionWithItems.items[0]);
    }
  }

  toggleSection(section: BlogSection): void {
    section.collapsed = !section.collapsed;
  }

  loadContent(item: BlogItem): void {
    this.selectedItem = item;
    this.http.get(item.file, { responseType: 'text' })
      .subscribe({
        next: (data: string) => {
          // Another post may have been picked while this one was loading.
          if (this.selectedItem !== item) { return; }
          this.selectedContent = this.sanitizer.bypassSecurityTrustHtml(data);
          window.scrollTo(0, 0);
        },
        error: (err) => {
          console.error('Error loading content:', err);
          this.selectedContent = 'Error loading content.';
        }
      });
  }

  toggleSidebar() {
    this.isSidebarOpen = !this.isSidebarOpen;
  }
}